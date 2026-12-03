// MCP servers in the Adapters view as the browser calls it: one entry per
// server, a query-string key never shown, and Remove for admins once no
// credential uses the server. The probe is asked against local fake servers.

import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { Access } from 'principal';

import type { TeamId } from '../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../generated/kysely/core/User';
import ExternalServiceType from '../../../../generated/kysely/automations/ExternalServiceType';
import { getAutomationsQb, getCoreQb } from '../../../../lib/kysely';
import { Context } from '../../../../services/context';
import { userPrincipal } from '../../../../services/principal';
import { ProvisioningService } from '../../../../services/provisioning';
import { startFakeMcpServer, type FakeMcpServer } from '../../../../scripts/dev/lib/fake_mcp';
import { cleanupTeam } from '../../../../test/harness/cleanup';
import { trpc } from '../../trpc';

// The lifecycle hooks call third-party APIs and are not the subject here.
jest.mock('../../../../services/credentials/credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));

import { persistCredential } from '../../../../services/credentials/persist_credential';
import { listMcpServers } from '../../../../services/translation_graph/adapters/mcp/servers';
import { adaptersRouter } from '../adapters';

type Person = { userId: UserId; access: Access };

let teamId: TeamId;
let admin: Person;
let alice: Person;
let bob: Person;
let serverId: string;
let credentialIds: string[];

async function makeUser(access: Access): Promise<Person> {
  const email = `adapters-mcp-${randomUUID().slice(0, 8)}@example.com`;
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

async function refusalOf<T>(person: Person, fn: (caller: ReturnType<typeof callerFor>) => Promise<T>): Promise<unknown> {
  try {
    await as(person, fn);
  } catch (error) {
    return error;
  }
  throw new Error('expected a refusal');
}

function connect(input: { person: Person; name: string; url: string; use: Parameters<typeof persistCredential>[0]['use'] }): Promise<string> {
  return persistCredential({
    teamId,
    userId: input.person.userId,
    name: input.name,
    type: ExternalServiceType.MCP,
    credentials: { url: input.url, token: 't' },
    use: input.use,
  });
}

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    .values({ id: teamId, name: `adapters-mcp-${teamId.slice(0, 8)}` })
    .execute();
  admin = await makeUser('admin');
  alice = await makeUser('write');
  bob = await makeUser('write');
  credentialIds = [
    await connect({ person: alice, name: 'linear_a', url: 'https://mcp.example.com/mcp?key=a-secret', use: [{ kind: 'user', userId: alice.userId }] }),
    await connect({ person: bob, name: 'linear_b', url: 'https://mcp.example.com/mcp?key=b-secret', use: [{ kind: 'team' }] }),
  ];
  const [server] = await listMcpServers(teamId);
  if (server === undefined) throw new Error('no MCP server was recorded');
  serverId = server.id;
});

afterAll(async () => {
  await cleanupTeam(teamId);
});

describe('MCP servers in the adapters view', () => {
  it('lists one entry per server and names it by host and path', async () => {
    const { items } = await as(bob, (c) => c.list());
    expect(items.filter((i) => i.kind === 'mcp')).toEqual([
      expect.objectContaining({ name: 'mcp.example.com/mcp', slug: `mcp:${serverId}`, reads: true, writes: true }),
    ]);
    expect(items.some((i) => i.slug === 'mcp')).toBe(false);
  });

  it('never shows the query-string key', async () => {
    const shown = JSON.stringify([await as(alice, (c) => c.list()), await as(alice, (c) => c.get({ slug: `mcp:${serverId}` }))]);
    expect(shown).not.toMatch(/secret/);
  });

  it('carries the stored address, without its query string', async () => {
    const detail = await as(alice, (c) => c.get({ slug: `mcp:${serverId}` }));
    expect(detail?.mcp?.address).toBe('https://mcp.example.com/mcp');
  });

  it('shows each person the credentials they may use, and counts them all', async () => {
    expect(await as(bob, (c) => c.get({ slug: `mcp:${serverId}` }))).toMatchObject({
      kind: 'mcp',
      credentials: [{ name: 'linear_b' }],
      mcp: { serverId, credentialCount: 2 },
      use: { kind: 'connect', line: 'mcp = connect `@lf/mcp` using linear_b', placeholder: false },
      added: { by: expect.any(String) },
      server: null,
    });
    const own = await as(alice, (c) => c.get({ slug: `mcp:${serverId}` }));
    expect(own?.credentials?.map((credential) => credential.name)).toEqual(['linear_a', 'linear_b']);
  });

  it('answers not found for a malformed MCP slug', async () => {
    expect(await as(bob, (c) => c.get({ slug: 'mcp:nope' }))).toBeNull();
    expect(await as(bob, (c) => c.get({ slug: `mcp:${randomUUID()}` }))).toBeNull();
  });

  it('hides the servers when MCP connections are switched off', async () => {
    jest.replaceProperty(await import('../../../../services/translation_graph/adapters/mcp/enabled'), 'MCP_CONNECTIONS_ENABLED', false);
    try {
      const { items } = await as(bob, (c) => c.list());
      expect(items.filter((i) => i.kind === 'mcp')).toEqual([]);
      expect(await as(bob, (c) => c.get({ slug: `mcp:${serverId}` }))).toBeNull();
    } finally {
      jest.restoreAllMocks();
    }
  });

  it('answers not found, not a count, when the server is removed by someone else after refusing', async () => {
    const servers = await import('../../../../services/translation_graph/adapters/mcp/servers');
    const { getMcpServer } = servers;
    // The existence check reads the server; the count after the refusal finds it gone.
    const reads = jest.spyOn(servers, 'getMcpServer').mockImplementationOnce(getMcpServer).mockResolvedValueOnce(null);
    const removals = jest.spyOn(servers, 'removeMcpServer');
    try {
      expect(await refusalOf(admin, (c) => c.removeMcpServer({ serverId }))).toMatchObject({ code: 'NOT_FOUND', message: 'No such MCP server.' });
      expect(reads).toHaveBeenCalledTimes(2);
      expect(await reads.mock.results[0]?.value).toEqual(expect.objectContaining({ id: serverId }));
      expect(removals).toHaveBeenCalledTimes(1);
      expect(await removals.mock.results[0]?.value).toBe('in-use');
    } finally {
      jest.restoreAllMocks();
    }
    expect(await listMcpServers(teamId)).toEqual([expect.objectContaining({ id: serverId, credentialIds })]);
  });

  it('only an admin removes, and only once no credential uses it', async () => {
    expect(await refusalOf(bob, (c) => c.removeMcpServer({ serverId }))).toMatchObject({ code: 'FORBIDDEN' });
    expect(await refusalOf(admin, (c) => c.removeMcpServer({ serverId }))).toMatchObject({
      code: 'PRECONDITION_FAILED',
      message: '2 credential(s) still use this server.',
    });
    await getAutomationsQb(['external_service_credentials'])
      .deleteFrom('external_service_credentials')
      .where('team_id', '=', teamId)
      .where('type', '=', ExternalServiceType.MCP)
      .execute();
    expect(credentialIds).toHaveLength(2);
    expect(await as(admin, (c) => c.removeMcpServer({ serverId }))).toEqual({ removed: true });
    expect(await as(admin, (c) => c.get({ slug: `mcp:${serverId}` }))).toBeNull();
    expect(await refusalOf(admin, (c) => c.removeMcpServer({ serverId }))).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('probing an address for sign-in', () => {
  const open: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    await Promise.all(open.splice(0).map((fake) => fake.close()));
  });

  async function startOpenServer(): Promise<{ url: string; close: () => Promise<void> }> {
    const handle = (req: IncomingMessage, res: import('node:http').ServerResponse): void => {
      void (async () => {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
        const server = new Server({ name: 'open', version: '1.0.0' }, { capabilities: { tools: {} } });
        server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [] }));
        res.on('close', () => {
          void transport.close();
          void server.close();
        });
        await server.connect(transport);
        await transport.handleRequest(req, res, raw === '' ? undefined : JSON.parse(raw));
      })().catch(() => res.end());
    };
    const http: HttpServer = createServer(handle);
    await new Promise<void>((done) => http.listen(0, '127.0.0.1', done));
    const address: AddressInfo | string | null = http.address();
    const port = typeof address === 'object' && address !== null ? address.port : 0;
    const fake = {
      url: `http://127.0.0.1:${port}/mcp`,
      close: () =>
        new Promise<void>((done) => {
          http.close(() => done());
          http.closeAllConnections();
        }),
    };
    open.push(fake);
    return fake;
  }

  it('answers true when the tools list opens with no token', async () => {
    const server = await startOpenServer();
    expect(await as(bob, (c) => c.probeMcpAddress({ url: `${server.url}?key=a-secret` }))).toEqual({ opensWithoutSignIn: true });
  });

  it('answers false when the server asks for sign-in', async () => {
    const fake: FakeMcpServer = await startFakeMcpServer({ kind: 'issues', token: 'needed' });
    open.push(fake);
    expect(await as(bob, (c) => c.probeMcpAddress({ url: `${fake.url}?key=a-secret` }))).toEqual({ opensWithoutSignIn: false });
  });

  it('refuses an address that is not public, without echoing its query string', async () => {
    for (const url of ['https://169.254.169.254/mcp?key=a-secret', 'http://10.0.0.5/mcp?key=a-secret']) {
      const refusal = await refusalOf(bob, (c) => c.probeMcpAddress({ url }));
      expect(refusal).toMatchObject({ code: 'BAD_REQUEST' });
      expect(JSON.stringify(refusal, Object.getOwnPropertyNames(refusal))).not.toMatch(/secret/);
    }
  });

  it('answers an error for an address nothing is listening on', async () => {
    const server = await startOpenServer();
    await server.close();
    const refusal = await refusalOf(bob, (c) => c.probeMcpAddress({ url: `${server.url}?key=a-secret` }));
    expect(refusal).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('could not be reached') });
    expect(JSON.stringify(refusal, Object.getOwnPropertyNames(refusal))).not.toMatch(/secret/);
  });

  it('answers an error, not a sign-in request, when a dead address spells 403 or forbidden', async () => {
    const server = await startOpenServer();
    await server.close();
    for (const suffix of ['/403/mcp', '/mcp?x=forbidden', '/mcp?code=401&note=Unauthorized']) {
      const refusal = await refusalOf(bob, (c) => c.probeMcpAddress({ url: `${server.url.replace('/mcp', '')}${suffix}` }));
      expect(refusal).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('could not be reached') });
    }
  });
});
