// MCP servers as team records: every path that stores or changes an MCP
// credential puts it under the server its address names, whoever connects,
// a server is removed only once no credential uses it, and the deploy step
// places the credentials stored before servers were records.

import { randomUUID } from 'node:crypto';

import type { Access } from 'principal';

import type { TeamId } from '../../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../../generated/kysely/core/User';
import type { ExternalServiceCredentialsId } from '../../../../../generated/kysely/automations/ExternalServiceCredentials';
import ExternalServiceType from '../../../../../generated/kysely/automations/ExternalServiceType';
import { getAutomationsQb, getCoreQb } from '../../../../../lib/kysely';
import { Context } from '../../../../context';
import { userPrincipal } from '../../../../principal';
import { ProvisioningService } from '../../../../provisioning';
import { cleanupTeam } from '../../../../../test/harness/cleanup';
import { trpc } from '../../../../../interfaces/trpc/trpc';

// The lifecycle hooks call third-party APIs and are not the subject here.
jest.mock('../../../../credentials/credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));

import { persistCredential } from '../../../../credentials/persist_credential';
import { deleteCredential } from '../../../../credentials/delete_credential';
import { credentialsRouter } from '../../../../../interfaces/trpc/views/credentials';
import { groupMcpCredentials, listMcpServers, removeMcpServer } from '../servers';

let teamId: TeamId;
let alice: UserId;
let bob: UserId;
const access: Access = 'write';

async function makeUser(): Promise<UserId> {
  const email = `mcp-servers-${randomUUID().slice(0, 8)}@example.com`;
  return (await ProvisioningService.provisionUser({ teamId, email, access })).userId;
}

function asUser<T>(userId: UserId, fn: (caller: ReturnType<ReturnType<typeof credentialsRouter>['createCaller']>) => Promise<T>): Promise<T> {
  const ctx = new Context();
  ctx.bindPrincipal(userPrincipal({ userId, teamId, access }));
  return ctx.runAsync(() => fn(credentialsRouter(trpc.procedure).createCaller({ authorise: async () => {} })));
}

function connectMcp(input: { userId: UserId; name: string; url: string }): Promise<string> {
  return persistCredential({
    teamId,
    userId: input.userId,
    name: input.name,
    type: ExternalServiceType.MCP,
    credentials: { url: input.url, token: 't' },
    use: [{ kind: 'team' }],
  });
}

async function serverIdOf(credentialId: string): Promise<string | null> {
  const row = await getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('id', '=', credentialId as ExternalServiceCredentialsId)
    .select('mcp_server_id')
    .executeTakeFirstOrThrow();
  return row.mcp_server_id;
}

beforeEach(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    .values({ id: teamId, name: `mcp-servers-${teamId.slice(0, 8)}` })
    .execute();
  alice = await makeUser();
  bob = await makeUser();
});

afterEach(async () => {
  await cleanupTeam(teamId);
});

describe('MCP servers', () => {
  it('puts two credentials for one address under one server, whoever adds them', async () => {
    const a = await connectMcp({ userId: alice, name: 'linear_a', url: 'https://mcp.example.com/mcp?key=a' });
    const b = await connectMcp({ userId: bob, name: 'linear_b', url: 'https://mcp.example.com/mcp?key=b' });
    const servers = await listMcpServers(teamId);
    expect(servers).toEqual([
      expect.objectContaining({ address: 'https://mcp.example.com/mcp', createdBy: alice, credentialIds: [a, b] }),
    ]);
    const stored = await getAutomationsQb(['mcp_server']).selectFrom('mcp_server').where('team_id', '=', teamId).selectAll().execute();
    expect(JSON.stringify(stored)).not.toContain('key=');
  });

  it('gives another address its own server', async () => {
    const a = await connectMcp({ userId: alice, name: 'linear_a', url: 'https://mcp.example.com/mcp?key=a' });
    const c = await connectMcp({ userId: bob, name: 'other_c', url: 'https://other.example.com/mcp' });
    const servers = await listMcpServers(teamId);
    expect(servers).toEqual([
      expect.objectContaining({ address: 'https://mcp.example.com/mcp', createdBy: alice, credentialIds: [a] }),
      expect.objectContaining({ address: 'https://other.example.com/mcp', createdBy: bob, credentialIds: [c] }),
    ]);
  });

  it('moves a credential whose address is changed', async () => {
    const a = await connectMcp({ userId: alice, name: 'linear_a', url: 'https://mcp.example.com/mcp?key=a' });
    const b = await connectMcp({ userId: bob, name: 'linear_b', url: 'https://mcp.example.com/mcp?key=b' });
    const before = await serverIdOf(a);

    await asUser(alice, (caller) => caller.change({ id: a, entry: { kind: 'fields', values: { url: 'https://other.example.com/mcp' } } }));

    const servers = await listMcpServers(teamId);
    const other = servers.find((server) => server.address === 'https://other.example.com/mcp');
    expect(other).toEqual(expect.objectContaining({ createdBy: alice, credentialIds: [a] }));
    expect(await serverIdOf(a)).toBe(other?.id);
    expect(servers.find((server) => server.id === before)).toEqual(expect.objectContaining({ credentialIds: [b] }));
  });

  it('refuses to remove a server a credential uses', async () => {
    const a = await connectMcp({ userId: alice, name: 'linear_a', url: 'https://mcp.example.com/mcp?key=a' });
    const b = await connectMcp({ userId: bob, name: 'linear_b', url: 'https://mcp.example.com/mcp?key=b' });
    const [server] = await listMcpServers(teamId);
    if (server === undefined) throw new Error('expected a server');
    const { id } = server;

    expect(await removeMcpServer({ teamId, id })).toBe('in-use');
    await deleteCredential({ teamId, id: a as ExternalServiceCredentialsId });
    expect(await removeMcpServer({ teamId, id })).toBe('in-use');
    await deleteCredential({ teamId, id: b as ExternalServiceCredentialsId });
    expect(await removeMcpServer({ teamId, id })).toBe('removed');
    expect(await removeMcpServer({ teamId, id })).toBe('not-found');
    expect(await listMcpServers(teamId)).toEqual([]);
  });

  it('groups ungrouped credentials once, and checks without writing', async () => {
    const a = await connectMcp({ userId: alice, name: 'linear_a', url: 'https://mcp.example.com/mcp?key=a' });
    // As a credential stored before servers were records.
    await getAutomationsQb(['external_service_credentials'])
      .updateTable('external_service_credentials')
      .set({ mcp_server_id: null })
      .where('id', '=', a as ExternalServiceCredentialsId)
      .execute();
    await getAutomationsQb(['mcp_server']).deleteFrom('mcp_server').where('team_id', '=', teamId).execute();

    expect(await groupMcpCredentials({ teamId, check: true })).toEqual({ grouped: 1, unreadable: 0 });
    expect(await listMcpServers(teamId)).toEqual([]);
    expect(await groupMcpCredentials({ teamId, check: false })).toEqual({ grouped: 1, unreadable: 0 });
    expect(await listMcpServers(teamId)).toEqual([
      expect.objectContaining({ address: 'https://mcp.example.com/mcp', createdBy: alice, credentialIds: [a] }),
    ]);
    expect(await groupMcpCredentials({ teamId, check: false })).toEqual({ grouped: 0, unreadable: 0 });
  });

  it('counts a credential it cannot read, and leaves it ungrouped', async () => {
    const odd = await persistCredential({
      teamId,
      userId: alice,
      name: 'not_mcp_shaped',
      type: ExternalServiceType.MCP,
      credentials: { address: 'https://mcp.example.com/mcp' },
      use: [{ kind: 'team' }],
    });
    expect(await groupMcpCredentials({ teamId, check: false })).toEqual({ grouped: 0, unreadable: 1 });
    expect(await serverIdOf(odd)).toBeNull();
    expect(await listMcpServers(teamId)).toEqual([]);
  });

  it('leaves other credentials alone', async () => {
    const affinity = await persistCredential({
      teamId,
      userId: alice,
      name: 'affinity_main',
      type: ExternalServiceType.AFFINITY,
      credentials: { apiKey: 'k' },
      use: [{ kind: 'team' }],
    });
    expect(await serverIdOf(affinity)).toBeNull();
    expect(await groupMcpCredentials({ teamId, check: false })).toEqual({ grouped: 0, unreadable: 0 });
    expect(await serverIdOf(affinity)).toBeNull();
    expect(await listMcpServers(teamId)).toEqual([]);
  });
});
