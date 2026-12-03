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
import { assertEncryptionConfigured, CredentialReconnectRequiredError, decryptToken } from '../../../../lib/credentials';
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
 *  uses stays: its credentials go first. Call it outside a transaction: the
 *  foreign key refusal it answers as `in-use` still aborts an open one, and
 *  every later statement in that transaction would then fail. */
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

type StoredUrl = { kind: 'url'; url: string } | { kind: 'misshapen' } | { kind: 'shell' } | { kind: 'undecryptable' };

/**
 * What a stored MCP credential names. `undecryptable` is a ciphertext the key
 * does not open, which is how a wrong key shows; a `shell` has no ciphertext
 * and `misshapen` contents are not an MCP credential's.
 */
async function storedUrl(row: { id: string; credentials: Buffer | null }): Promise<StoredUrl> {
  let plaintext: string;
  try {
    plaintext = await decryptToken(row.credentials, row.id);
  } catch (err) {
    return err instanceof CredentialReconnectRequiredError ? { kind: 'shell' } : { kind: 'undecryptable' };
  }
  try {
    const parsed = mcpCredsShape.safeParse(JSON.parse(plaintext));
    return parsed.success ? { kind: 'url', url: parsed.data.url } : { kind: 'misshapen' };
  } catch {
    return { kind: 'misshapen' };
  }
}

export interface GroupCounts {
  grouped: number;
  /** Credentials left as they are: no ciphertext, another shape, or no server in the URL. */
  unreadable: number;
  /** Credentials the key did not open. */
  undecryptable: number;
  /** Credentials the key opened. */
  decrypted: number;
}

/** How many stored credentials to try the key on before judging it wrong. */
const KEY_SAMPLE = 5;

/**
 * Whether the deployment's key opens a stored credential other than the
 * ungrouped MCP ones: those the step reads again on every run are the ones it
 * could not open before, so they cannot tell a wrong key from a damaged
 * credential. The newest are tried, as the likeliest to be under the current key.
 */
async function keyOpensAnotherCredential(teamId: TeamId | undefined): Promise<boolean> {
  let query = getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('credentials', 'is not', null)
    .where((eb) => eb.or([eb('type', '!=', ExternalServiceType.MCP), eb('mcp_server_id', 'is not', null)]))
    .select(['id', 'credentials'])
    .orderBy('created_at', 'desc')
    .limit(KEY_SAMPLE);
  if (teamId !== undefined) query = query.where('team_id', '=', teamId);
  for (const row of await query.execute()) {
    try {
      await decryptToken(row.credentials, row.id);
      return true;
    } catch {
      // Damaged or written under another key: try the next.
    }
  }
  return false;
}

/**
 * A wrong key opens nothing. When the ungrouped MCP credentials found open
 * none, the key is tried on other stored credentials (of `teamId` when given):
 * if one opens, the key is right and the ones it could not open are damaged,
 * so they are only reported; if none opens, the deployment's key is not the
 * one they were stored under, and carrying on would leave every MCP server off
 * the Adapters page without a failure.
 */
export async function assertKeyOpenedCredentials(input: {
  counts: Pick<GroupCounts, 'undecryptable' | 'decrypted'>;
  teamId?: TeamId;
}): Promise<void> {
  const { counts } = input;
  if (counts.undecryptable === 0 || counts.decrypted > 0) return;
  if (await keyOpensAnotherCredential(input.teamId)) return;
  throw new Error(
    `none of the ${counts.undecryptable} MCP credential(s) found could be decrypted, nor could any other stored credential tried: ENCRYPTION_MASTER_KEY or ENCRYPTION_SALT_BASE64 is most likely not the pair this database was written under (if the key is right, enter those credentials again or delete them)`,
  );
}

/**
 * Place every MCP credential not yet under a server (those stored before
 * servers were records), oldest first, so each server's creator is whoever
 * connected to it first. A credential that cannot be decrypted or read, or
 * whose URL names no server, is counted and left as it is. With `check`, only
 * counts. Placed credentials are never read again, so a second run finds
 * nothing to do. Throws when the encryption key pair is not configured; the
 * caller judges a wrong key from the counts (`assertKeyOpenedCredentials`).
 *
 * The write only lands on the credential as it was read: one a live api
 * placed, changed or deleted meanwhile is skipped, and counted nowhere.
 */
export async function groupMcpCredentials(input: { teamId?: TeamId; check: boolean }): Promise<GroupCounts> {
  assertEncryptionConfigured();
  let query = ungroupedMcpCredentials().select(['id', 'team_id', 'user_id', 'credentials', 'created_at']).orderBy('created_at').orderBy('id');
  if (input.teamId !== undefined) query = query.where('team_id', '=', input.teamId);
  const rows = await query.execute();
  const counts: GroupCounts = { grouped: 0, unreadable: 0, undecryptable: 0, decrypted: 0 };
  for (const row of rows) {
    const stored = await storedUrl(row);
    if (stored.kind === 'undecryptable') {
      counts.undecryptable++;
      counts.unreadable++;
      continue;
    }
    if (stored.kind === 'shell') {
      counts.unreadable++;
      continue;
    }
    counts.decrypted++;
    if (stored.kind === 'misshapen' || mcpServerAddress(stored.url) === null) {
      counts.unreadable++;
      continue;
    }
    if (input.check) {
      counts.grouped++;
    } else if (await placeUngroupedMcpCredential({ row, url: stored.url })) {
      counts.grouped++;
    }
  }
  return counts;
}

/** Place a credential read as `row`, only while it is still ungrouped and its
 *  contents are the ones read. The row is locked for the placement, so a
 *  concurrent change waits instead of being overwritten. */
export async function placeUngroupedMcpCredential(input: {
  row: { id: string; team_id: string; user_id: string | null; credentials: Buffer | null; created_at: Date };
  url: string;
}): Promise<boolean> {
  const { row } = input;
  if (!isCredentialId(row.id) || row.credentials === null) return false;
  const credentialId = row.id;
  const address = mcpServerAddress(input.url);
  if (address === null) return false;
  const teamId = teamIdOf(row.team_id);
  return inOneTransaction(async () => {
    const unchanged = await getAutomationsQb(['external_service_credentials'])
      .selectFrom('external_service_credentials')
      .where('id', '=', credentialId)
      .where('mcp_server_id', 'is', null)
      .where('credentials', '=', row.credentials)
      .select('id')
      .forUpdate()
      .executeTakeFirst();
    if (unchanged === undefined) return false;
    const serverId = await serverAt({ teamId, address, userId: row.user_id, at: row.created_at });
    await getAutomationsQb(['external_service_credentials'])
      .updateTable('external_service_credentials')
      .set({ mcp_server_id: serverId })
      .where('id', '=', credentialId)
      .execute();
    return true;
  });
}
