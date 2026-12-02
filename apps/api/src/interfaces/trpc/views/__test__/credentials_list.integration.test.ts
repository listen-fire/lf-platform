// The Credentials page's two reads as the browser calls them: the list (every
// credential the caller is shown, with the deployment's built-in channels) and
// one credential's or one channel's detail, under today's access decisions.

import { randomUUID } from 'node:crypto';

import type { Access } from 'principal';

import type { TeamId } from '../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../generated/kysely/core/User';
import type { TriggerId } from '../../../../generated/kysely/automations/Trigger';
import type { ExternalServiceCredentialsId } from '../../../../generated/kysely/automations/ExternalServiceCredentials';
import ExternalServiceType from '../../../../generated/kysely/automations/ExternalServiceType';
import { getAutomationsQb, getCoreQb } from '../../../../lib/kysely';
import { Context } from '../../../../services/context';
import { userPrincipal } from '../../../../services/principal';
import { ProvisioningService } from '../../../../services/provisioning';
import { cleanupTeam } from '../../../../test/harness/cleanup';
import { trpc } from '../../trpc';

// The lifecycle hooks call third-party APIs and are not the subject here.
jest.mock('../../../../services/credentials/credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));

import { persistCredential } from '../../../../services/credentials/persist_credential';
import { storePendingCredentials } from '../../../../lib/pendingCredentials';
import { services } from '../../../../adapters/registry';
import { credentialsRouter } from '../credentials';
import { triggersRouter } from '../triggers';

type Person = { userId: UserId; access: Access };

let teamId: TeamId;
let admin: Person;
let member: Person;

async function makeUser(access: Access): Promise<Person> {
  const email = `list-${randomUUID().slice(0, 8)}@example.com`;
  const { userId } = await ProvisioningService.provisionUser({ teamId, email, access });
  return { userId, access };
}

function callerFor() {
  return credentialsRouter(trpc.procedure).createCaller({ authorise: async () => {} });
}

function as<T>(person: Person, fn: (caller: ReturnType<typeof callerFor>) => Promise<T>): Promise<T> {
  const ctx = new Context();
  ctx.bindPrincipal(userPrincipal({ userId: person.userId, teamId, access: person.access }));
  return ctx.runAsync(() => fn(callerFor()));
}

/** The refusal a call ends in, caught inside the context (which re-emits an error it ends in). */
function refusalOf(person: Person, fn: (caller: ReturnType<typeof callerFor>) => Promise<unknown>): Promise<unknown> {
  return as(person, (c) =>
    fn(c).then(
      () => {
        throw new Error('expected the call to be refused');
      },
      (err: unknown) => err,
    ),
  );
}

async function addTrigger(input: { name: string; kind: string; credentialsId?: string }): Promise<string> {
  const id = randomUUID() as TriggerId;
  await getAutomationsQb(['trigger'])
    .insertInto('trigger')
    .values({
      id,
      team_id: teamId,
      name: input.name,
      kind: input.kind,
      credentials_id: (input.credentialsId ?? null) as ExternalServiceCredentialsId | null,
      movement_id: null,
    })
    .execute();
  return id;
}

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    .values({ id: teamId, name: `cred-list-${teamId.slice(0, 8)}` })
    .execute();
  admin = await makeUser('admin');
  member = await makeUser('write');
});

afterAll(async () => {
  await getAutomationsQb(['trigger']).deleteFrom('trigger').where('team_id', '=', teamId).execute();
  await cleanupTeam(teamId);
});

describe('credentials.list and credentials.detail', () => {
  it('built-ins: email and WhatsApp for the team, and no web upload', async () => {
    const { builtIns } = await as(member, (c) => c.list());
    expect(builtIns.map((row) => row.channel)).toEqual(['email', 'whatsapp']);
    for (const row of builtIns) expect(row).toMatchObject({ how: 'built-in', users: { kind: 'team' } });
  });

  it('lists a credential with its facts and never its secret', async () => {
    const id = await persistCredential({
      teamId,
      userId: member.userId,
      name: 'affinity_listed',
      type: ExternalServiceType.AFFINITY,
      credentials: { apiKey: 'listed-secret-key' },
      use: [{ kind: 'team' }],
    });
    const { credentials } = await as(member, (c) => c.list());
    expect(credentials.find((row) => row.id === id)).toMatchObject({ system: 'Affinity', how: 'key', locked: false });
    const detail = await as(member, (c) => c.detail({ id }));
    expect(detail.fields).toEqual([{ name: 'apiKey', label: 'API key', secret: true }]);
    expect(JSON.stringify(detail)).not.toContain('listed-secret-key');
  });

  it('detail names the automations listening through a credential', async () => {
    const id = await persistCredential({
      teamId,
      userId: member.userId,
      name: 'affinity_used',
      type: ExternalServiceType.AFFINITY,
      credentials: { apiKey: 'used-secret-key' },
      use: [{ kind: 'team' }],
    });
    const triggerId = await addTrigger({ name: 'Deal intake', kind: 'affinity', credentialsId: id });
    const detail = await as(member, (c) => c.detail({ id }));
    expect(detail.usedBy.automations).toEqual([{ id: triggerId, name: 'Deal intake' }]);
  });

  it('a locked credential: NOT_FOUND to a member, its access facts to an admin', async () => {
    const id = await persistCredential({
      teamId,
      userId: member.userId,
      name: 'affinity_members_only',
      type: ExternalServiceType.AFFINITY,
      credentials: { apiKey: 'locked-secret-key' },
      use: [{ kind: 'user', userId: member.userId }],
    });
    const other = await makeUser('write');
    expect(await refusalOf(other, (c) => c.detail({ id }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusalOf(other, (c) => c.detail({ id: randomUUID() }))).toMatchObject({ code: 'NOT_FOUND' });

    const seen = await as(admin, (c) => c.detail({ id }));
    expect(seen).toMatchObject({ locked: true, users: { kind: 'not-you' }, fields: [], programLines: [], actions: [] });
    expect(JSON.stringify(seen)).not.toContain('locked-secret-key');
  });

  it('builtInDetail names the automations listening on the channel', async () => {
    const triggerId = await addTrigger({ name: 'Inbox watcher', kind: 'email' });
    const detail = await as(member, (c) => c.builtInDetail({ channel: 'email' }));
    expect(detail).toMatchObject({ channel: 'email', system: 'Email', how: 'built-in', users: { kind: 'team' } });
    expect(detail.usedBy).toEqual({ automations: [{ id: triggerId, name: 'Inbox watcher' }], movements: [] });
  });
});

describe('an Attio credential shows the way it was connected', () => {
  const before = services.attio;
  // This deployment signs in to Attio, so the type alone would say sign-in.
  const signsIn = { generateInstallUrl: async () => 'https://attio.example.test/authorize' } as unknown as NonNullable<typeof services.attio>;
  beforeAll(() => {
    services.attio = signsIn;
  });
  afterAll(() => {
    services.attio = before;
  });

  /** While `run` runs, this deployment has no Attio sign-in and takes a pasted token. */
  async function whilePasting<T>(run: () => Promise<T>): Promise<T> {
    services.attio = undefined;
    try {
      return await run();
    } finally {
      services.attio = signsIn;
    }
  }

  const ATTIO = { kind: 'type', type: ExternalServiceType.ATTIO } as const;

  const detailNamed = async (name: string) => {
    const { credentials } = await as(member, (c) => c.list());
    const row = credentials.find((r) => r.name === name);
    if (row === undefined) throw new Error(`no credential ${name}`);
    return as(member, (c) => c.detail({ id: row.id }));
  };

  it('a pasted token is a key, with Replace key, never signed in', async () => {
    await whilePasting(() =>
      as(member, (c) =>
        c.create({
          service: ATTIO,
          name: 'attio_pasted',
          use: [{ kind: 'team' }],
          entry: { kind: 'fields', values: { accessToken: 'attio-pasted-secret' } },
        }),
      ),
    );
    const detail = await detailNamed('attio_pasted');
    expect(detail).toMatchObject({ system: 'Attio', how: 'key', status: null, actions: ['replace-key', 'delete'] });
    expect(JSON.stringify(detail)).not.toContain('attio-pasted-secret');
  });

  it('a sign-in is a sign-in', async () => {
    const claimToken = await storePendingCredentials({ accessToken: 'attio-oauth-secret' }, member.userId);
    await as(member, (c) =>
      c.create({ service: ATTIO, name: 'attio_signed_in', use: [{ kind: 'team' }], entry: { kind: 'claim', claimToken } }),
    );
    expect(await detailNamed('attio_signed_in')).toMatchObject({ how: 'sign-in', status: 'signed-in', actions: ['reconnect', 'delete'] });
  });

  it('a row from before the record shows as the type connects here, until a key replaces it', async () => {
    const id = await persistCredential({
      teamId,
      userId: member.userId,
      name: 'attio_unmarked',
      type: ExternalServiceType.ATTIO,
      credentials: { accessToken: 'attio-unmarked-secret' },
      use: [{ kind: 'team' }],
    });
    expect(await detailNamed('attio_unmarked')).toMatchObject({ how: 'sign-in' });
    await whilePasting(() =>
      as(member, (c) => c.change({ id, entry: { kind: 'fields', values: { accessToken: 'attio-replaced-secret' } } })),
    );
    expect(await detailNamed('attio_unmarked')).toMatchObject({ how: 'key', actions: ['replace-key', 'delete'] });
  });
});

describe('triggers.otherTriggers', () => {
  it('lists a trigger of a kind nothing covers, and not a Slack one', async () => {
    const otherId = await addTrigger({ name: 'Odd source', kind: 'SOMETHING_NEW' });
    await addTrigger({ name: 'Slack source', kind: 'SLACK' });
    const ctx = new Context();
    ctx.bindPrincipal(userPrincipal({ userId: member.userId, teamId, access: member.access }));
    const rows = await ctx.runAsync(() =>
      triggersRouter(trpc.procedure).createCaller({ authorise: async () => {} }).otherTriggers(),
    );
    expect(rows).toEqual([{ id: otherId, name: 'Odd source', kindLabel: 'Something New', configSummary: '—' }]);
  });
});
