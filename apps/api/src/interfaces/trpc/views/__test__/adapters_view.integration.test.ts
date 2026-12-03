// The Adapters page's two reads as the browser calls them: the list and one
// adapter's fixed detail, as seen by a person who may use only some credentials.

import { randomUUID } from 'node:crypto';

import type { Access } from 'principal';

import type { TeamId } from '../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../generated/kysely/core/User';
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
import { upsertRemoteAdapter } from '../../../../services/translation_graph/adapters/remote/store';
import { adaptersRouter } from '../adapters';

type Person = { userId: UserId; access: Access };

let teamId: TeamId;
let admin: Person;
let member: Person;

async function makeUser(access: Access): Promise<Person> {
  const email = `adapters-${randomUUID().slice(0, 8)}@example.com`;
  const { userId } = await ProvisioningService.provisionUser({ teamId, email, access });
  return { userId, access };
}

function callerFor() {
  return adaptersRouter(trpc.procedure).createCaller({ authorise: async () => {} });
}

function as<T>(person: Person, fn: (caller: ReturnType<typeof callerFor>) => Promise<T>): Promise<T> {
  const ctx = new Context();
  ctx.bindPrincipal(userPrincipal({ userId: person.userId, teamId, access: person.access }));
  return ctx.runAsync(() => fn(callerFor()));
}

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    .values({ id: teamId, name: `adapters-view-${teamId.slice(0, 8)}` })
    .execute();
  admin = await makeUser('admin');
  member = await makeUser('write');
});

afterAll(async () => {
  await getAutomationsQb(['remote_adapter']).deleteFrom('remote_adapter').where('team_id', '=', teamId).execute();
  await cleanupTeam(teamId);
});

describe('adapters.list and adapters.get', () => {
  it('lists built-ins with their kind and hides the generic MCP entry', async () => {
    const { items } = await as(member, (c) => c.list());
    expect(items.find((i) => i.slug === 'cron')).toMatchObject({ name: 'Schedule', kind: 'built-in' });
    expect(items.some((i) => i.slug === 'mcp')).toBe(false);
    expect(await as(member, (c) => c.get({ slug: 'mcp' }))).toBeNull();
  });

  it('gives Schedule a listen, no credentials and no server', async () =>
    expect(await as(member, (c) => c.get({ slug: 'cron' }))).toMatchObject({
      kind: 'built-in',
      added: null,
      use: { kind: 'listen' },
      credentials: null,
      server: null,
      mcp: null,
      usedBy: [],
    }));

  it('prints the connect line with a placeholder until the caller has a credential', async () => {
    expect(await as(member, (c) => c.get({ slug: 'affinity' }))).toMatchObject({
      use: { kind: 'connect', line: 'affinity = connect `@lf/affinity` using <credential>', placeholder: true },
      credentials: [],
    });
    const id = await persistCredential({
      teamId,
      userId: member.userId,
      name: 'aff_main',
      type: ExternalServiceType.AFFINITY,
      credentials: { apiKey: 'k' },
      use: [{ kind: 'team' }],
    });
    expect(await as(member, (c) => c.get({ slug: 'affinity' }))).toMatchObject({
      use: { kind: 'connect', line: 'affinity = connect `@lf/affinity` using aff_main', placeholder: false },
      credentials: [{ id, name: 'aff_main' }],
    });
  });

  it('does not name a credential the caller may not use', async () => {
    await persistCredential({
      teamId,
      userId: admin.userId,
      name: 'aff_private',
      type: ExternalServiceType.AFFINITY,
      credentials: { apiKey: 'k' },
      use: [{ kind: 'user', userId: admin.userId }],
    });
    const detail = await as(member, (c) => c.get({ slug: 'affinity' }));
    expect(JSON.stringify(detail)).not.toContain('aff_private');
  });

  it('shows an installed server with its address, date and problem', async () => {
    await upsertRemoteAdapter({
      teamId,
      manifest: {
        protocolVersion: 2,
        adapterType: 'acme_crm',
        baseUrl: 'https://adapter.example.com/rpc',
        authStrategy: { kind: 'bearer' },
        supportedTriggers: ['event'],
        runtimeCapabilities: { traversal: { incoming: false, edgeProperties: false }, resources: false },
        methods: ['manifest', 'resolveEntity'],
      },
    });
    expect(await as(member, (c) => c.get({ slug: 'acme_crm' }))).toMatchObject({
      kind: 'server',
      added: { by: null, on: expect.any(String) },
      server: { address: 'https://adapter.example.com/rpc', lastRead: null, problem: null },
    });
  });

  it('answers not found for the knowledge graph when its product does not run', async () => {
    const was = process.env.LISTEN_FIRE_PRODUCTS;
    process.env.LISTEN_FIRE_PRODUCTS = 'core,automations,valuations,asks';
    try {
      expect((await as(member, (c) => c.list())).items.some((i) => i.slug === 'kg')).toBe(false);
      expect(await as(member, (c) => c.get({ slug: 'kg' }))).toBeNull();
    } finally {
      if (was === undefined) delete process.env.LISTEN_FIRE_PRODUCTS;
      else process.env.LISTEN_FIRE_PRODUCTS = was;
    }
  });
});
