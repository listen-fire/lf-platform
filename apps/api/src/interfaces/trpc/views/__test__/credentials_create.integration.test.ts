// The Credentials page's one form, as the browser calls it: the services it
// offers, starting a sign-in, creating a credential from what was entered,
// signed into or made by Listen-Fire, and changing one in place.

import { randomUUID } from 'node:crypto';

import type { Access } from 'principal';

import type { TeamId } from '../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../generated/kysely/core/User';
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

const mockStaticModuleCredential = jest.fn(async (_input: unknown) => ({ credentialsId: 'module-credential' }));
jest.mock('../../../../services/credentials/remote_module_connect', () => ({
  ...jest.requireActual('../../../../services/credentials/remote_module_connect'),
  createStaticRemoteModuleCredential: (input: unknown) => mockStaticModuleCredential(input),
}));

// A module's sign-in: the install's OAuth app and the provider's token answer.
const mockInstallPayload = jest.fn(async (..._args: unknown[]) => ({
  secret: 'server-secret',
  oauthClients: { oauth: { clientId: 'host-app', clientSecret: 'host-app-secret' } },
}));
jest.mock('../../../../services/translation_graph/adapters/resolve', () => ({
  ...jest.requireActual('../../../../services/translation_graph/adapters/resolve'),
  loadRemoteInstallPayload: (...args: unknown[]) => mockInstallPayload(...args),
}));
const mockExchange = jest.fn(async (..._args: unknown[]) => ({ fields: { access_token: 'new-access', refresh_token: 'new-refresh' } }));
jest.mock('movement-engine/public/secrets', () => ({
  ...jest.requireActual('movement-engine/public/secrets'),
  exchangeOAuth2Code: (...args: unknown[]) => mockExchange(...args),
}));

// Gmail's live checks: what Google answers for a refresh token, and for a named mailbox.
const GMAIL_SIGNED_IN = {
  mailbox: 'deals@example.com',
  accessToken: 'gmail-access',
  refreshToken: 'gmail-refresh',
  expiresAt: 4102444800000,
  grantedScopes: ['https://www.googleapis.com/auth/gmail.readonly'],
};
const mockConnectByRefreshToken = jest.fn(async (_input: unknown) => ({ ok: true as const, credentials: GMAIL_SIGNED_IN }));
const mockValidateMailbox = jest.fn(async (_input: unknown) => ({ ok: true as const, profile: { emailAddress: 'desk@example.com', historyId: '1' } }));
jest.mock('../../../../adapters/gmail/apiClient', () => ({
  ...jest.requireActual('../../../../adapters/gmail/apiClient'),
  connectGmailByRefreshToken: (input: unknown) => mockConnectByRefreshToken(input),
  validateGmailMailbox: (input: unknown) => mockValidateMailbox(input),
}));

import { decryptToken } from '../../../../lib/credentials';
import { getFlowUserId } from '../../../../lib/oauthFlows';
import { storePendingCredentials } from '../../../../lib/pendingCredentials';
import { services } from '../../../../adapters/registry';
import { persistCredential } from '../../../../services/credentials/persist_credential';
import { completeRemoteModuleSignIn } from '../../../../services/credentials/remote_module_connect';
import { credentialsRouter } from '../credentials';

type Person = { userId: UserId; access: Access };

let teamId: TeamId;
let member: Person;
let other: Person;

async function makeUser(access: Access): Promise<Person> {
  const email = `create-${randomUUID().slice(0, 8)}@example.com`;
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

async function storedRow(id: string) {
  return getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('id', '=', id as ExternalServiceCredentialsId)
    .select(['id', 'name', 'credentials', 'set_by_user_id', 'app_id'])
    .executeTakeFirstOrThrow();
}

async function storedCredentials(id: string): Promise<unknown> {
  const row = await storedRow(id);
  return JSON.parse(await decryptToken(row.credentials, id));
}

const AFFINITY = { kind: 'type', type: ExternalServiceType.AFFINITY } as const;
const ATTIO = { kind: 'type', type: ExternalServiceType.ATTIO } as const;
const ONLY_MEMBER = () => [{ kind: 'user' as const, userId: member.userId }];

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    .values({ id: teamId, name: `cred-create-${teamId.slice(0, 8)}` })
    .execute();
  member = await makeUser('write');
  other = await makeUser('write');
});

afterAll(async () => {
  // A Listen-Fire made credential's minted key names its creator with no cascade.
  await getCoreQb(['api_key']).deleteFrom('api_key').where('team_id', '=', teamId).execute();
  await cleanupTeam(teamId);
});

describe('credentials.services', () => {
  it('offers each connectable service with its description', async () => {
    const offered = await as(member, (c) => c.services());
    expect(offered.find((service) => service.system === 'Affinity')).toMatchObject({ ref: AFFINITY, how: 'key' });
  });
});

describe('credentials.create', () => {
  it('create a key credential: stores it, set by the caller, with the use list given', async () => {
    const { id } = await as(member, (c) =>
      c.create({ service: AFFINITY, name: 'affinity_created', use: ONLY_MEMBER(), entry: { kind: 'fields', values: { apiKey: 'k1' } } }),
    );
    const row = await storedRow(id);
    expect(row).toMatchObject({ name: 'affinity_created', set_by_user_id: member.userId });
    expect(await storedCredentials(id)).toEqual({ apiKey: 'k1' });
    expect(await as(member, (c) => c.detail({ id }))).toMatchObject({ users: { kind: 'only-you' } });
  });

  it('a member who is not a team admin creates an MCP credential, stored with their address and token', async () => {
    const { id } = await as(member, (c) =>
      c.create({
        service: { kind: 'type', type: ExternalServiceType.MCP },
        name: 'mcp_by_member',
        use: ONLY_MEMBER(),
        entry: { kind: 'fields', values: { url: 'https://mcp.example.com/mcp', token: 'member-token' } },
      }),
    );
    expect(await storedRow(id)).toMatchObject({ name: 'mcp_by_member', set_by_user_id: member.userId });
    expect(await storedCredentials(id)).toMatchObject({ url: 'https://mcp.example.com/mcp', token: 'member-token' });
  });

  it('create refuses a missing required field, naming it by its label', async () => {
    const refusal = await refusalOf(member, (c) =>
      c.create({ service: AFFINITY, name: 'affinity_missing', use: ONLY_MEMBER(), entry: { kind: 'fields', values: {} } }),
    );
    expect(refusal).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('API key') });
  });

  it('refuses a name a program cannot import, with the message modules give, storing nothing', async () => {
    const refusal = await refusalOf(member, (c) =>
      c.create({ service: AFFINITY, name: 'Google Drive', use: ONLY_MEMBER(), entry: { kind: 'fields', values: { apiKey: 'k1' } } }),
    );
    expect(refusal).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('not a credential name a movement can import') });
    const stored = await getAutomationsQb(['external_service_credentials'])
      .selectFrom('external_service_credentials')
      .where('team_id', '=', teamId)
      .where('name', '=', 'Google Drive')
      .select(['id'])
      .execute();
    expect(stored).toEqual([]);
  });

  it('refuses a way in the service does not offer', async () => {
    const refusal = await refusalOf(member, (c) =>
      c.create({ service: AFFINITY, name: 'affinity_made', use: ONLY_MEMBER(), entry: { kind: 'made-by-listen-fire' } }),
    );
    expect(refusal).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('Affinity') });
  });

  it('create a module static credential: goes through the module credential service', async () => {
    const { id } = await as(member, (c) =>
      c.create({
        service: { kind: 'module', adapterType: 'hubspot', declaredCredential: 'api_key' },
        name: 'team_hubspot',
        use: ONLY_MEMBER(),
        entry: { kind: 'fields', values: { token: 't' } },
      }),
    );
    expect(id).toBe('module-credential');
    expect(mockStaticModuleCredential).toHaveBeenCalledWith(
      expect.objectContaining({
        teamId,
        userId: member.userId,
        adapterType: 'hubspot',
        declaredCredential: 'api_key',
        name: 'team_hubspot',
        use: ONLY_MEMBER(),
        fields: { token: 't' },
      }),
    );
  });

  describe('Attio, on a deployment that signs in to it', () => {
    const before = services.attio;
    beforeAll(() => {
      services.attio = { generateInstallUrl: async () => 'https://attio.example.test/authorize' } as unknown as NonNullable<typeof services.attio>;
    });
    afterAll(() => {
      services.attio = before;
    });

    it('a claimed sign-in records that it was signed in', async () => {
      const claimToken = await storePendingCredentials({ accessToken: 'attio-oauth-secret' }, member.userId);
      const { id } = await as(member, (c) =>
        c.create({ service: { kind: 'type', type: ExternalServiceType.ATTIO }, name: 'attio_created', use: ONLY_MEMBER(), entry: { kind: 'claim', claimToken } }),
      );
      expect(await storedRow(id)).toMatchObject({ app_id: 'attio-oauth' });
    });

    it("refuses another person's sign-in, and one that has expired or was used", async () => {
      const othersClaim = await storePendingCredentials({ apiKey: 'theirs' }, other.userId);
      const refused = await refusalOf(member, (c) =>
        c.create({ service: ATTIO, name: 'attio_theirs', use: ONLY_MEMBER(), entry: { kind: 'claim', claimToken: othersClaim } }),
      );
      expect(refused).toMatchObject({ code: 'FORBIDDEN' });
      const unknown = await refusalOf(member, (c) =>
        c.create({ service: ATTIO, name: 'attio_unknown', use: ONLY_MEMBER(), entry: { kind: 'claim', claimToken: 'never-issued' } }),
      );
      expect(unknown).toMatchObject({ code: 'BAD_REQUEST' });
    });

    it('a reconnect by claim keeps the sign-in record, with the new token', async () => {
      const first = await storePendingCredentials({ accessToken: 'attio-first' }, member.userId);
      const { id } = await as(member, (c) =>
        c.create({ service: ATTIO, name: 'attio_reconnected', use: ONLY_MEMBER(), entry: { kind: 'claim', claimToken: first } }),
      );
      const again = await storePendingCredentials({ accessToken: 'attio-again' }, member.userId);
      await as(member, (c) => c.change({ id, entry: { kind: 'claim', claimToken: again } }));
      expect(await storedRow(id)).toMatchObject({ name: 'attio_reconnected', app_id: 'attio-oauth' });
      expect(await storedCredentials(id)).toEqual({ accessToken: 'attio-again' });
    });

    it('refuses typed fields, which only the sign-in replaces here', async () => {
      const refusal = await refusalOf(member, (c) =>
        c.create({
          service: { kind: 'type', type: ExternalServiceType.ATTIO },
          name: 'attio_typed',
          use: ONLY_MEMBER(),
          entry: { kind: 'fields', values: { accessToken: 'typed' } },
        }),
      );
      expect(refusal).toMatchObject({ code: 'BAD_REQUEST' });
    });
  });
});

describe('credentials.change', () => {
  it('change keeps id and name, and stores the new key', async () => {
    const { id } = await as(member, (c) =>
      c.create({ service: AFFINITY, name: 'affinity_changed', use: ONLY_MEMBER(), entry: { kind: 'fields', values: { apiKey: 'k1' } } }),
    );
    const changed = await as(member, (c) => c.change({ id, entry: { kind: 'fields', values: { apiKey: 'k2' } } }));
    expect(changed).toEqual({ id });
    expect(await storedRow(id)).toMatchObject({ name: 'affinity_changed', set_by_user_id: member.userId });
    expect(await storedCredentials(id)).toEqual({ apiKey: 'k2' });
  });

  describe('a field the change leaves out keeps its stored value', () => {
    let id: string;
    beforeEach(async () => {
      ({ id } = await as(member, (c) =>
        c.create({
          service: AFFINITY,
          name: `affinity_merged_${randomUUID().slice(0, 8)}`,
          use: ONLY_MEMBER(),
          entry: { kind: 'fields', values: { apiKey: 'k1', webhookSignatureKey: 'w1' } },
        }),
      ));
    });

    it('Replace key with only the key keeps the webhook signature key', async () => {
      await as(member, (c) => c.change({ id, entry: { kind: 'fields', values: { apiKey: 'k2' } } }));
      expect(await storedCredentials(id)).toEqual({ apiKey: 'k2', webhookSignatureKey: 'w1' });
    });

    it('an optional field sent empty is cleared', async () => {
      await as(member, (c) => c.change({ id, entry: { kind: 'fields', values: { webhookSignatureKey: '' } } }));
      expect(await storedCredentials(id)).toEqual({ apiKey: 'k1' });
    });

    it('a required field sent empty is refused, and nothing changes', async () => {
      const refusal = await refusalOf(member, (c) => c.change({ id, entry: { kind: 'fields', values: { apiKey: '' } } }));
      expect(refusal).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('API key') });
      expect(await storedCredentials(id)).toEqual({ apiKey: 'k1', webhookSignatureKey: 'w1' });
    });
  });

  it('a pasted Attio token, changed, is recorded as pasted', async () => {
    // No sign-in app for Attio here, so a row from before the record is a key.
    const id = await persistCredential({
      teamId,
      userId: member.userId,
      name: 'attio_unmarked',
      type: ExternalServiceType.ATTIO,
      credentials: { accessToken: 'attio-before' },
      use: ONLY_MEMBER(),
    });
    expect(await storedRow(id)).toMatchObject({ app_id: null });
    await as(member, (c) => c.change({ id, entry: { kind: 'fields', values: { accessToken: 'attio-pasted' } } }));
    expect(await storedRow(id)).toMatchObject({ app_id: 'attio-token' });
  });

  it('a Listen-Fire made credential changes only its address, keeping its key', async () => {
    const { id } = await as(member, (c) =>
      c.create({
        service: { kind: 'type', type: ExternalServiceType.NATIVE_VALUATIONS },
        name: 'valuations_made',
        use: ONLY_MEMBER(),
        entry: { kind: 'made-by-listen-fire' },
      }),
    );
    const minted = await storedCredentials(id);
    await as(member, (c) => c.change({ id, entry: { kind: 'made-by-listen-fire', baseUrl: 'https://valuations.example.test/api/v1/' } }));
    expect(await storedCredentials(id)).toEqual({ ...(minted as object), baseUrl: 'https://valuations.example.test' });
  });

  it('a Listen-Fire made credential takes its endpoint from the form, and Edit changes only what was typed', async () => {
    const VALUATIONS = { kind: 'type', type: ExternalServiceType.NATIVE_VALUATIONS } as const;
    const { id } = await as(member, (c) =>
      c.create({
        service: VALUATIONS,
        name: 'valuations_form',
        use: ONLY_MEMBER(),
        entry: { kind: 'fields', values: { baseUrl: 'https://one.example.test' } },
      }),
    );
    const minted = await storedCredentials(id);
    expect(minted).toMatchObject({ baseUrl: 'https://one.example.test' });

    // Nothing typed: the endpoint and the key both stay.
    await as(member, (c) => c.change({ id, entry: { kind: 'fields', values: {} } }));
    expect(await storedCredentials(id)).toEqual(minted);

    await as(member, (c) => c.change({ id, entry: { kind: 'fields', values: { baseUrl: 'https://two.example.test' } } }));
    expect(await storedCredentials(id)).toEqual({ ...(minted as object), baseUrl: 'https://two.example.test' });

    // Emptied: back to this deployment, the key kept.
    await as(member, (c) => c.change({ id, entry: { kind: 'fields', values: { baseUrl: '' } } }));
    const { baseUrl: _dropped, ...kept } = minted as Record<string, unknown>;
    expect(await storedCredentials(id)).toEqual(kept);

    const refusal = await refusalOf(member, (c) => c.change({ id, entry: { kind: 'fields', values: { baseUrl: 'not a url' } } }));
    expect(refusal).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('Endpoint') });
  });

  it("a Listen-Fire made credential whose key can't be read is refused, saying to delete it and add it again", async () => {
    const { id } = await as(member, (c) =>
      c.create({
        service: { kind: 'type', type: ExternalServiceType.NATIVE_VALUATIONS },
        name: 'valuations_unreadable',
        use: ONLY_MEMBER(),
        entry: { kind: 'made-by-listen-fire' },
      }),
    );
    await getAutomationsQb(['external_service_credentials'])
      .updateTable('external_service_credentials')
      .set({ credentials: null })
      .where('id', '=', id as ExternalServiceCredentialsId)
      .execute();
    const refusal = await refusalOf(member, (c) =>
      c.change({ id, entry: { kind: 'fields', values: { baseUrl: 'https://three.example.test' } } }),
    );
    expect(refusal).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('delete it and add it again') });
  });

  it('answers a credential that does not exist as not found', async () => {
    const refusal = await refusalOf(member, (c) => c.change({ id: randomUUID(), entry: { kind: 'fields', values: { apiKey: 'k' } } }));
    expect(refusal).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('Gmail', () => {
  const GMAIL = { kind: 'type', type: ExternalServiceType.GOOGLE_GMAIL } as const;
  const before = services.gmail;

  /** A mailbox row of the retired per-user sign-in: marked so, or from before the mark. */
  async function retiredRow(name: string, appId: 'gmail-oauth' | null): Promise<string> {
    const id = await persistCredential({
      teamId,
      userId: member.userId,
      name,
      type: ExternalServiceType.GOOGLE_GMAIL,
      credentials: { accessToken: 'per-user-access', refreshToken: 'per-user-refresh' },
      use: ONLY_MEMBER(),
    });
    await getAutomationsQb(['external_service_credentials'])
      .updateTable('external_service_credentials')
      .set({ app_id: appId })
      .where('id', '=', id as ExternalServiceCredentialsId)
      .execute();
    return id;
  }

  describe('on a deployment that signs in to a mailbox', () => {
    beforeAll(() => {
      services.gmail = { generateInstallUrl: async () => 'https://accounts.example.test/authorize' } as unknown as NonNullable<
        typeof services.gmail
      >;
    });
    afterAll(() => {
      services.gmail = before;
    });

    it('a sign-in creates a mailbox recorded as signed into', async () => {
      const claimToken = await storePendingCredentials(GMAIL_SIGNED_IN, member.userId);
      const { id } = await as(member, (c) =>
        c.create({ service: GMAIL, name: 'gmail_signed_in', use: ONLY_MEMBER(), entry: { kind: 'claim', claimToken } }),
      );
      expect(await storedRow(id)).toMatchObject({ app_id: 'gmail-oauth-mailbox' });
      expect(await as(member, (c) => c.detail({ id }))).toMatchObject({ status: 'signed-in', identity: 'deals@example.com' });
    });

    it('a pasted refresh token creates a mailbox recorded as signed into', async () => {
      const { id } = await as(member, (c) =>
        c.create({ service: GMAIL, name: 'gmail_pasted', use: ONLY_MEMBER(), entry: { kind: 'fields', values: { refreshToken: 'pasted' } } }),
      );
      expect(await storedRow(id)).toMatchObject({ app_id: 'gmail-oauth-mailbox' });
      expect(await storedCredentials(id)).toEqual(GMAIL_SIGNED_IN);
    });

    it('a row of the retired sign-in needs reconnecting, and a reconnect makes it a working mailbox under its own name', async () => {
      const id = await retiredRow('gmail_retired_marked', 'gmail-oauth');
      expect(await as(member, (c) => c.detail({ id }))).toMatchObject({ status: 'needs-reconnect', actions: ['reconnect', 'delete'] });
      const claimToken = await storePendingCredentials(GMAIL_SIGNED_IN, member.userId);
      await as(member, (c) => c.change({ id, entry: { kind: 'claim', claimToken } }));
      expect(await storedRow(id)).toMatchObject({ name: 'gmail_retired_marked', app_id: 'gmail-oauth-mailbox' });
      expect(await as(member, (c) => c.detail({ id }))).toMatchObject({ status: 'signed-in', identity: 'deals@example.com' });
    });

    it('a row from before the mark, reconnected by pasting a refresh token, becomes a working mailbox', async () => {
      const id = await retiredRow('gmail_retired_unmarked', null);
      await as(member, (c) => c.change({ id, entry: { kind: 'fields', values: { refreshToken: 'pasted-again' } } }));
      expect(await storedRow(id)).toMatchObject({ app_id: 'gmail-oauth-mailbox' });
      expect(await storedCredentials(id)).toEqual(GMAIL_SIGNED_IN);
    });
  });

  describe('on a deployment delegated to name its mailboxes', () => {
    beforeAll(() => {
      services.gmail = undefined;
      process.env.GMAIL_CONNECT_METHOD = 'delegated';
    });
    afterAll(() => {
      services.gmail = before;
      delete process.env.GMAIL_CONNECT_METHOD;
    });

    it('naming a mailbox creates one recorded as delegated', async () => {
      const { id } = await as(member, (c) =>
        c.create({ service: GMAIL, name: 'gmail_named', use: ONLY_MEMBER(), entry: { kind: 'fields', values: { mailbox: 'desk@example.com' } } }),
      );
      expect(await storedRow(id)).toMatchObject({ app_id: 'gmail-delegated' });
      expect(await storedCredentials(id)).toEqual({ mailbox: 'desk@example.com' });
    });

    it('a row of the retired sign-in is connected again by naming its mailbox', async () => {
      const id = await retiredRow('gmail_retired_named', null);
      const detail = await as(member, (c) => c.detail({ id }));
      expect(detail).toMatchObject({ status: 'needs-reconnect', service: { how: 'key' } });
      await as(member, (c) => c.change({ id, entry: { kind: 'fields', values: { mailbox: 'desk@example.com' } } }));
      expect(await storedRow(id)).toMatchObject({ app_id: 'gmail-delegated' });
      expect(await as(member, (c) => c.detail({ id }))).toMatchObject({ status: null, identity: 'desk@example.com' });
    });
  });
});

describe('Slack', () => {
  it("a row of the legacy app, signed into again, moves to the Listen-Fire app movements run on", async () => {
    const workspace = `T${randomUUID().slice(0, 8)}`;
    const id = await persistCredential({
      teamId,
      userId: member.userId,
      name: 'slack_legacy',
      type: ExternalServiceType.SLACK,
      credentials: { accessToken: 'xoxb-legacy', teamId: workspace },
      use: ONLY_MEMBER(),
      appId: 'legacy',
    });
    expect(await as(member, (c) => c.detail({ id }))).toMatchObject({ status: 'needs-reconnect' });
    const claimToken = await storePendingCredentials({ accessToken: 'xoxb-new', teamId: workspace }, member.userId);
    await as(member, (c) => c.change({ id, entry: { kind: 'claim', claimToken } }));
    expect(await storedRow(id)).toMatchObject({ name: 'slack_legacy', app_id: 'listen-fire' });
    expect(await as(member, (c) => c.detail({ id }))).toMatchObject({ status: 'signed-in' });
  });
});

describe('credentials.startSignIn', () => {
  const before = services.dropbox;
  afterEach(() => {
    services.dropbox = before;
  });

  it('startSignIn for an unconfigured provider answers unavailable', async () => {
    services.dropbox = undefined;
    expect(await as(member, (c) => c.startSignIn({ service: { kind: 'type', type: ExternalServiceType.DROPBOX } }))).toEqual({ unavailable: true });
  });

  it('a configured provider answers its sign-in address, bound to the caller', async () => {
    const state = `state-${randomUUID()}`;
    services.dropbox = { generateInstallUrl: () => `https://dropbox.example.test/authorize?state=${state}` } as unknown as NonNullable<typeof services.dropbox>;
    expect(await as(member, (c) => c.startSignIn({ service: { kind: 'type', type: ExternalServiceType.DROPBOX } }))).toEqual({
      url: `https://dropbox.example.test/authorize?state=${state}`,
    });
    expect(getFlowUserId(state)).toBe(member.userId);
  });

  it('refuses a service that is not signed into', async () => {
    expect(await refusalOf(member, (c) => c.startSignIn({ service: AFFINITY }))).toMatchObject({ code: 'BAD_REQUEST' });
  });
});

describe("reconnecting a module's sign-in", () => {
  const MANIFEST = {
    protocolVersion: 2,
    adapterType: 'hubspot',
    baseUrl: 'https://module.example.com',
    authStrategy: { kind: 'bearer' },
    supportedTriggers: [],
    runtimeCapabilities: { traversal: { incoming: false, edgeProperties: false }, resources: false },
    methods: ['describe'],
    credentials: [
      {
        name: 'oauth',
        kind: 'oauth2',
        fields: [],
        oauth2: {
          authorizeUrl: 'https://provider.example.com/oauth/authorize',
          tokenUrl: 'https://provider.example.com/oauth/token',
          scopes: ['deals.read'],
        },
      },
    ],
  };

  beforeAll(async () => {
    const secretId = await persistCredential({
      teamId,
      userId: other.userId,
      name: 'hubspot_install',
      type: ExternalServiceType.REMOTE,
      appId: 'hubspot',
      credentials: { secret: 'server-secret' },
      use: [{ kind: 'team' }],
    });
    await getAutomationsQb(['remote_adapter'])
      .insertInto('remote_adapter')
      .values({
        team_id: teamId,
        adapter_type: 'hubspot',
        base_url: MANIFEST.baseUrl,
        auth_strategy: JSON.stringify(MANIFEST.authStrategy),
        credentials_id: secretId as ExternalServiceCredentialsId,
        manifest: JSON.stringify(MANIFEST),
      })
      .execute();
  });

  it('rewrites the same credential: same id, name and use list, new tokens, set by the caller', async () => {
    const id = await persistCredential({
      teamId,
      userId: other.userId,
      name: 'team_hubspot_signed_in',
      type: ExternalServiceType.REMOTE,
      appId: 'hubspot',
      declaredCredential: 'oauth',
      credentials: { access_token: 'old-access', refresh_token: 'old-refresh' },
      use: [{ kind: 'team' }],
    });
    const started = await as(member, (c) => c.startSignIn({ replaces: id }));
    if (!('url' in started)) throw new Error('expected a sign-in address');
    const state = new URL(started.url).searchParams.get('state') ?? '';
    expect(getFlowUserId(state)).toBe(member.userId);

    expect(await completeRemoteModuleSignIn({ state, code: 'code' })).toEqual({ credentialsId: id, name: 'team_hubspot_signed_in' });
    expect(await storedRow(id)).toMatchObject({ name: 'team_hubspot_signed_in', set_by_user_id: member.userId });
    expect(await storedCredentials(id)).toEqual({ access_token: 'new-access', refresh_token: 'new-refresh' });
    expect(await as(member, (c) => c.detail({ id }))).toMatchObject({ users: { kind: 'team' } });
  });

  it('refuses a reconnect of a credential the caller may not use, as one that does not exist', async () => {
    const id = await persistCredential({
      teamId,
      userId: other.userId,
      name: 'others_hubspot',
      type: ExternalServiceType.REMOTE,
      appId: 'hubspot',
      declaredCredential: 'oauth',
      credentials: { access_token: 'theirs' },
      use: [{ kind: 'user', userId: other.userId }],
    });
    expect(await refusalOf(member, (c) => c.startSignIn({ replaces: id }))).toMatchObject({ code: 'NOT_FOUND' });
  });
});
