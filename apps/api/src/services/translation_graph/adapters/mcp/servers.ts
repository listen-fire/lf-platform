// Each MCP server a team connects to is a record, found by its address, and
// each MCP credential points at its server. Two people connecting to the same
// server each hold their own token under the one record. The address is what
// the credential's URL names without its query string or fragment, which can
// carry a key: that part stays inside the encrypted credential and is never
// stored on, or shown from, the server record.

import type { TeamId } from '../../../../generated/kysely/core/Team';
import type { ExternalServiceCredentialsId } from '../../../../generated/kysely/automations/ExternalServiceCredentials';
import type { McpServerId } from '../../../../generated/kysely/automations/McpServer';
import ExternalServiceType from '../../../../generated/kysely/automations/ExternalServiceType';
import { decryptToken } from '../../../../lib/credentials';
import { getAutomationsQb } from '../../../../lib/kysely';
import { inOneTransaction } from '../../../context/one_transaction';
import { mcpCredsShape } from './index';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isServerId(id: string): id is McpServerId {
  return UUID.test(id);
}

function isCredentialId(id: string): id is ExternalServiceCredentialsId {
  return UUID.test(id);
}

/**
 * The server a URL names: scheme, host (lower case, default port dropped) and
 * path, with no trailing slash, query string, fragment or user info. Null when
 * the URL does not parse or is not http(s).
 */
export function mcpServerAddress(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
}

/** How a server is named on a page: its host and path, without the scheme. */
export function mcpServerName(address: string): string {
  let parsed: URL;
  try {
    parsed = new URL(address);
  } catch {
    return address;
  }
  return `${parsed.host}${parsed.pathname.replace(/\/+$/, '')}`;
}

/** The adapter slug an MCP server is opened by. */
export function mcpServerSlug(id: string): string {
  return `mcp:${id}`;
}

/** The server id an adapter slug names, or null when it names no MCP server. */
export function mcpServerIdOfSlug(slug: string): string | null {
  if (!slug.startsWith('mcp:')) return null;
  const id = slug.slice('mcp:'.length);
  return UUID.test(id) ? id : null;
}

export interface McpServer {
  id: string;
  address: string;
  createdBy: string | null;
  createdAt: Date;
  /** Every team credential on it, oldest first, whoever may use them. */
  credentialIds: string[];
}

/** The team's server at `address`, held against removal until the caller's
 *  transaction ends; created when there is none. */
async function serverAt(input: { teamId: TeamId; address: string; userId: string | null; at: Date | undefined }): Promise<McpServerId> {
  // A removal that commits between the insert and the read leaves nothing to
  // read; the second insert makes it again.
  for (let attempt = 0; attempt < 2; attempt++) {
    await getAutomationsQb(['mcp_server'])
      .insertInto('mcp_server')
      .values({
        team_id: input.teamId,
        address: input.address,
        created_by_user_id: input.userId,
        ...(input.at !== undefined ? { created_at: input.at } : {}),
      })
      .onConflict((conflict) => conflict.columns(['team_id', 'address']).doNothing())
      .execute();
    const server = await getAutomationsQb(['mcp_server'])
      .selectFrom('mcp_server')
      .where('team_id', '=', input.teamId)
      .where('address', '=', input.address)
      .select('id')
      .forKeyShare()
      .executeTakeFirst();
    if (server !== undefined) return server.id;
  }
  throw new Error(`the MCP server at ${input.address} was removed while a credential was placed under it`);
}

/**
 * Point a credential at the server its URL names, creating the server when
 * the team has none at that address. Returns the server's id, or null when the
 * URL names no server (the credential then points at none).
 */
export async function placeMcpCredential(input: {
  teamId: TeamId;
  credentialId: string;
  url: string;
  userId: string | null;
  at?: Date;
}): Promise<string | null> {
  const { credentialId } = input;
  if (!isCredentialId(credentialId)) throw new Error(`"${credentialId}" is not a credential id`);
  const address = mcpServerAddress(input.url);
  return inOneTransaction(async () => {
    const serverId = address === null ? null : await serverAt({ teamId: input.teamId, address, userId: input.userId, at: input.at });
    await getAutomationsQb(['external_service_credentials'])
      .updateTable('external_service_credentials')
      .set({ mcp_server_id: serverId })
      .where('id', '=', credentialId)
      .where('team_id', '=', input.teamId)
      .execute();
    return serverId;
  });
}

async function serversOf(teamId: TeamId, only?: McpServerId): Promise<McpServer[]> {
  let servers = getAutomationsQb(['mcp_server'])
    .selectFrom('mcp_server')
    .where('team_id', '=', teamId)
    .select(['id', 'address', 'created_by_user_id', 'created_at'])
    .orderBy('created_at')
    .orderBy('id');
  if (only !== undefined) servers = servers.where('id', '=', only);
  const rows = await servers.execute();
  if (rows.length === 0) return [];
  const credentials = await getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('team_id', '=', teamId)
    .where('mcp_server_id', 'in', rows.map((row) => row.id))
    .select(['id', 'mcp_server_id'])
    .orderBy('created_at')
    .orderBy('id')
    .execute();
  return rows.map((row) => ({
    id: row.id,
    address: row.address,
    createdBy: row.created_by_user_id,
    createdAt: row.created_at,
    credentialIds: credentials.filter((credential) => credential.mcp_server_id === row.id).map((credential) => credential.id),
  }));
}

/** The team's MCP servers, oldest first. */
export async function listMcpServers(teamId: TeamId): Promise<McpServer[]> {
  return serversOf(teamId);
}

export async function getMcpServer(input: { teamId: TeamId; id: string }): Promise<McpServer | null> {
  if (!isServerId(input.id)) return null;
  return (await serversOf(input.teamId, input.id))[0] ?? null;
}

function isForeignKeyViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === '23503';
}

/** Remove a server no credential points at. A server some credential still
 *  uses stays: its credentials go first. */
export async function removeMcpServer(input: { teamId: TeamId; id: string }): Promise<'removed' | 'in-use' | 'not-found'> {
  const { id } = input;
  if (!isServerId(id)) return 'not-found';
  const inUse = await getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('team_id', '=', input.teamId)
    .where('mcp_server_id', '=', id)
    .select('id')
    .executeTakeFirst();
  if (inUse !== undefined) return 'in-use';
  try {
    const removed = await getAutomationsQb(['mcp_server'])
      .deleteFrom('mcp_server')
      .where('id', '=', id)
      .where('team_id', '=', input.teamId)
      .executeTakeFirst();
    return removed.numDeletedRows > BigInt(0) ? 'removed' : 'not-found';
  } catch (err) {
    // A credential placed under it since the check: the foreign key keeps it.
    if (isForeignKeyViolation(err)) return 'in-use';
    throw err;
  }
}

/** The teams holding an MCP credential not yet placed under a server. */
export async function teamsWithUngroupedMcpCredentials(): Promise<TeamId[]> {
  const rows = await ungroupedMcpCredentials()
    .select('team_id')
    .distinct()
    .orderBy('team_id')
    .execute();
  return rows.map((row) => teamIdOf(row.team_id));
}

function isTeamId(id: string): id is TeamId {
  return UUID.test(id);
}

/** The opaque tenant id a row stores, as the team's id it is. */
function teamIdOf(id: string): TeamId {
  if (!isTeamId(id)) throw new Error(`"${id}" is not a team id`);
  return id;
}

function ungroupedMcpCredentials() {
  return getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('type', '=', ExternalServiceType.MCP)
    .where('mcp_server_id', 'is', null)
    .where('credentials', 'is not', null);
}

/** The URL a stored MCP credential names, or null when it cannot be read. */
async function storedUrl(row: { id: string; credentials: Buffer | null }): Promise<string | null> {
  try {
    const parsed = mcpCredsShape.safeParse(JSON.parse(await decryptToken(row.credentials, row.id)));
    return parsed.success ? parsed.data.url : null;
  } catch {
    return null;
  }
}

/**
 * Place every MCP credential not yet under a server (those stored before
 * servers were records), oldest first, so each server's creator is whoever
 * connected to it first. A credential that cannot be decrypted or read, or
 * whose URL names no server, is counted as unreadable and left as it is. With
 * `check`, only counts. Placed credentials are never read again, so a second
 * run finds nothing to do.
 */
export async function groupMcpCredentials(input: { teamId?: TeamId; check: boolean }): Promise<{ grouped: number; unreadable: number }> {
  let query = ungroupedMcpCredentials().select(['id', 'team_id', 'user_id', 'credentials', 'created_at']).orderBy('created_at').orderBy('id');
  if (input.teamId !== undefined) query = query.where('team_id', '=', input.teamId);
  const rows = await query.execute();
  let grouped = 0;
  let unreadable = 0;
  for (const row of rows) {
    const url = await storedUrl(row);
    if (url === null || mcpServerAddress(url) === null) {
      unreadable++;
      continue;
    }
    if (!input.check) {
      await placeMcpCredential({ teamId: teamIdOf(row.team_id), credentialId: row.id, url, userId: row.user_id, at: row.created_at });
    }
    grouped++;
  }
  return { grouped, unreadable };
}
