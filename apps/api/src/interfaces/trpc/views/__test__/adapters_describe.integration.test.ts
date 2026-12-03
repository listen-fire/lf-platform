// The adapter page's live read as the browser calls it: what an adapter
// starts an automation with and offers, read through a credential the reader
// may use. MCP servers are real local servers speaking the protocol.

import { randomUUID } from 'node:crypto';

import type { Access } from 'principal';

import type { TeamId } from '../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../generated/kysely/core/User';
import ExternalServiceType from '../../../../generated/kysely/automations/ExternalServiceType';
import { getCoreQb } from '../../../../lib/kysely';
import { Context } from '../../../../services/context';
import { userPrincipal } from '../../../../services/principal';
import { ProvisioningService } from '../../../../services/provisioning';
import { startFakeMcpServer, type FakeMcpServer } from '../../../../scripts/dev/lib/fake_mcp';
import { FAKE_CRM_ADAPTER_TYPE, fakeCrmManifest, startFakeCrmServer, type FakeCrmServer } from '../../../../scripts/dev/fake_crm_adapter';
import { cleanupTeam } from '../../../../test/harness/cleanup';
import { trpc } from '../../trpc';

// The lifecycle hooks call third-party APIs and are not the subject here.
jest.mock('../../../../services/credentials/credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));

import { persistCredential } from '../../../../services/credentials/persist_credential';
import { listMcpServers, mcpServerAddress } from '../../../../services/translation_graph/adapters/mcp/servers';
import { installRemoteAdapterFromManifest } from '../../../../services/translation_graph/adapters/remote/install';
import { adaptersRouter } from '../adapters';

type Person = { userId: UserId; access: Access };

let teamId: TeamId;
let admin: Person;
let member: Person;
let issues: FakeMcpServer;
let issuesServerId: string;
let deadServerId: string;
let crm: FakeCrmServer;

async function makeUser(access: Access): Promise<Person> {
  const email = `adapters-describe-${randomUUID().slice(0, 8)}@example.com`;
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

async function connectMcp(name: string, url: string): Promise<string> {
  await persistCredential({
    teamId,
    userId: member.userId,
    name,
    type: ExternalServiceType.MCP,
    credentials: { url, token: 'issues-token' },
    use: [{ kind: 'team' }],
  });
  const server = (await listMcpServers(teamId)).find((candidate) => candidate.address === mcpServerAddress(url));
  if (server === undefined) throw new Error(`no MCP server was recorded for ${name}`);
  return server.id;
}

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    .values({ id: teamId, name: `adapters-describe-${teamId.slice(0, 8)}` })
    .execute();
  admin = await makeUser('admin');
  member = await makeUser('write');
  issues = await startFakeMcpServer({ kind: 'issues', token: 'issues-token' });
  issuesServerId = await connectMcp('linear', issues.url);
  const closed = await startFakeMcpServer({ kind: 'issues', token: 'issues-token' });
  const closedUrl = closed.url;
  await closed.close();
  deadServerId = await connectMcp('gone', closedUrl);
  crm = await startFakeCrmServer({ secret: 'describe-crm-secret' });
  await installRemoteAdapterFromManifest({
    teamId,
    userId: null,
    manifest: fakeCrmManifest(crm.baseUrl),
    secret: 'describe-crm-secret',
    use: [{ kind: 'team' }],
  });
}, 60_000);

afterAll(async () => {
  await issues.close();
  await crm.close().catch(() => {});
  await cleanupTeam(teamId);
});

describe('adapters.describe', () => {
  it('describes Schedule from its own walk, with a listen example', async () => {
    const d = await as(member, (c) => c.describe({ slug: 'cron' }));
    expect(d).toMatchObject({
      state: 'catalog',
      through: null,
      records: [],
      listenExample: 'listen to cron-[t:Ticks WHERE t.Schedule == "…"]-> fire `My automation`',
    });
    expect(d?.state === 'catalog' ? d.events.map((e) => [e.name, e.fields?.map((f) => f.name)]) : []).toEqual([
      ['Ticks', ['Fired at', 'Schedule', 'Zone']],
    ]);
  });

  it('describes a Listen-Fire server that does not walk from its schema alone', async () => {
    const d = await as(member, (c) => c.describe({ slug: FAKE_CRM_ADAPTER_TYPE }));
    expect(d).toMatchObject({ state: 'catalog', listenExample: null });
    if (d?.state !== 'catalog') throw new Error(`expected a catalog, got ${JSON.stringify(d)}`);
    expect(d.events.map((e) => [e.name, e.fields?.map((f) => f.name)])).toEqual([
      ['Company', ['id', 'Name', 'Description']],
      ['Company → Comments', ['Id', 'Text']],
    ]);
    expect(d.records.map((r) => [r.name, r.read, r.create, r.update, r.delete, r.fields?.map((f) => f.name)])).toEqual([
      ['Company', false, true, true, true, ['Name', 'Description', 'id']],
    ]);
  });

  it("needs-credential when the only credential is someone else's", async () => {
    await persistCredential({
      teamId,
      userId: admin.userId,
      name: 'aff_admin_only',
      type: ExternalServiceType.AFFINITY,
      credentials: { apiKey: 'k' },
      use: [{ kind: 'user', userId: admin.userId }],
    });
    expect(await as(member, (c) => c.describe({ slug: 'affinity' }))).toEqual({ state: 'needs-credential' });
  });

  it("reads an MCP server's tools through the caller's own credential", async () => {
    const d = await as(member, (c) => c.describe({ slug: `mcp:${issuesServerId}` }));
    expect(d).toMatchObject({ state: 'tools', through: { name: 'linear' } });
    expect(d?.state === 'tools' ? d.tools.map((t) => t.name) : []).toEqual(['create_issue', 'search_issues']);
  });

  it('an unreachable MCP server answers failed, and get still answers', async () => {
    expect(await as(member, (c) => c.describe({ slug: `mcp:${deadServerId}` }))).toEqual({ state: 'failed' });
    expect(await as(member, (c) => c.get({ slug: `mcp:${deadServerId}` }))).toMatchObject({ kind: 'mcp' });
  });

  it('answers null for an unknown slug', async () => {
    expect(await as(member, (c) => c.describe({ slug: 'nope' }))).toBeNull();
  });

  it('answers null for an MCP server when MCP connections are switched off', async () => {
    jest.replaceProperty(await import('../../../../services/translation_graph/adapters/mcp/enabled'), 'MCP_CONNECTIONS_ENABLED', false);
    try {
      expect(await as(member, (c) => c.describe({ slug: `mcp:${issuesServerId}` }))).toBeNull();
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('answers null for the knowledge graph when its product does not run', async () => {
    const was = process.env.LISTEN_FIRE_PRODUCTS;
    process.env.LISTEN_FIRE_PRODUCTS = 'core,automations,valuations,asks';
    try {
      expect(await as(member, (c) => c.describe({ slug: 'kg' }))).toBeNull();
    } finally {
      if (was === undefined) delete process.env.LISTEN_FIRE_PRODUCTS;
      else process.env.LISTEN_FIRE_PRODUCTS = was;
    }
  });

  describe('a picked credential', () => {
    let ownName: string;
    let ownId: string;
    let othersPrivateId: string;
    let otherAdapterId: string;

    beforeAll(async () => {
      const addOwn = async (name: string) =>
        persistCredential({
          teamId,
          userId: member.userId,
          name,
          type: ExternalServiceType.AFFINITY,
          credentials: { apiKey: 'k' },
          use: [{ kind: 'user', userId: member.userId }],
        });
      await addOwn('aff_member_first');
      ownName = 'aff_member_pick';
      await addOwn(ownName);
      const mine = await as(member, (c) => c.get({ slug: 'affinity' }));
      const own = mine?.credentials?.find((credential) => credential.name === ownName);
      if (own === undefined) throw new Error('the member cannot use their own credential');
      ownId = own.id;
      // 'aff_admin_only' (made above, private to the admin) is not in the member's list.
      const adminDetail = await as(admin, (c) => c.get({ slug: 'affinity' }));
      const theirs = adminDetail?.credentials?.find((credential) => credential.name === 'aff_admin_only');
      if (theirs === undefined) throw new Error('the admin cannot use their own credential');
      othersPrivateId = theirs.id;
      const mcpDetail = await as(member, (c) => c.get({ slug: `mcp:${issuesServerId}` }));
      const linear = mcpDetail?.credentials?.find((credential) => credential.name === 'linear');
      if (linear === undefined) throw new Error('the member cannot use the linear credential');
      otherAdapterId = linear.id;
    });

    it('reads through a usable credential picked by id, not the oldest one', async () => {
      const d = await as(member, (c) => c.describe({ slug: 'affinity', credentialId: ownId }));
      expect(d).toMatchObject({ state: 'catalog', through: { id: ownId, name: ownName } });
      const byDefault = await as(member, (c) => c.describe({ slug: 'affinity' }));
      expect(byDefault).toMatchObject({ state: 'catalog', through: { name: 'aff_member_first' } });
    });

    it("refuses another member's private credential with no description", async () => {
      expect(await as(member, (c) => c.describe({ slug: 'affinity', credentialId: othersPrivateId }))).toBeNull();
    });

    it("refuses a credential of another adapter with no description", async () => {
      expect(await as(member, (c) => c.describe({ slug: 'affinity', credentialId: otherAdapterId }))).toBeNull();
    });

    it('refuses a nonexistent credential with no description', async () => {
      expect(await as(member, (c) => c.describe({ slug: 'affinity', credentialId: randomUUID() }))).toBeNull();
    });

    it('gives all three refusals the identical answer', async () => {
      const answers = await Promise.all(
        [othersPrivateId, otherAdapterId, randomUUID()].map((credentialId) =>
          as(member, (c) => c.describe({ slug: 'affinity', credentialId })).then(
            (value) => ({ value }),
            (error: unknown) => ({ error: String(error) }),
          ),
        ),
      );
      expect(answers[1]).toEqual(answers[0]);
      expect(answers[2]).toEqual(answers[0]);
    });
  });
});
