/**
 * tRPC surface for the Adapters pages: the systems movements connect to and
 * act on. Two kinds appear side by side: the deployment's bundled adapters
 * (only those this deployment could make work, `bundledAdapterUsable`), and the
 * team's own modules installed by address. A module that only serves plugins
 * is no system, so it is the Plugins pages' to show.
 *
 * A program connects a module by its package (``connect `@lf/attio` ``), the
 * platform's own and a team's by `#` and its key (`connect #kg`); a run host
 * unit (`manual`, `cron`) is always connected and listened to by name, so it
 * has no connect line.
 */

import { WRITE_METHODS, type AdapterManifest } from 'movement-engine/public/adapter';
import { credentialImportNames } from 'movement-engine/public/catalog';
import { MCP_ADAPTER_TYPE } from '@listen-fire/mcp/manifest';
import { TRPCError } from '@trpc/server';
import { McpConnection } from '@listen-fire/mcp/client';
import { z } from 'zod';

import type { TeamId } from '../../../generated/kysely/core/Team';

import { memberLabels } from '../../../services/credentials/connect_link';
import { currentContext } from '../../../services/context';
import { connectableServices, type ServiceDescription } from '../../../services/credentials/service_description';
import { describeAdapter, needsCredential, type AdapterDescription } from '../../../services/adapter_pages/describe';
import { bundledAdapterUsable } from '../../../services/usable_built_ins';
import { connectWrittenAs } from '../../../services/translation_graph/adapters/builtin_modules';
import { MCP_CONNECTIONS_ENABLED, MCP_DISABLED_MESSAGE } from '../../../services/translation_graph/adapters/mcp/enabled';
import { MCP_PLATFORM_MANIFEST } from '../../../services/translation_graph/adapters/mcp';
import {
  getMcpServer,
  listMcpServers,
  mcpServerAddress,
  mcpServerIdOfSlug,
  mcpServerName,
  mcpServerSlug,
  removeMcpServer,
  type McpServer,
} from '../../../services/translation_graph/adapters/mcp/servers';
import { moduleKindOf } from '../../../services/translation_graph/adapters/remote/module_checks';
import { remoteAdapterManifest } from '../../../services/translation_graph/adapters/remote/manifest';
import { listRemoteAdapters, parseStoredManifest, type RemoteAdapterRow } from '../../../services/translation_graph/adapters/remote/store';
import { listAdapterManifests } from '../../../services/translation_graph/adapters/registry';
import { automationsUsing, type UsedByTarget } from '../../../services/adapter_pages/used_by';
import { callerAudience } from '../../../services/translation_graph/movement/audience';
import { loadCredentialRows } from '../../../services/translation_graph/movement/catalog';
import { EXEMPT, decidesEach } from '../../access_route';
import { actingPrincipal, isTeamAdmin, teamAdminProcedure as sharedTeamAdminProcedure, userProcedure as sharedUserProcedure } from '../procedures';
import { publicFetch, RefusedUrl } from '../../../lib/net/public_fetch';
import { trpc } from '../trpc';

export type AdapterKind = 'built-in' | 'server' | 'mcp';

export interface AdapterListItem {
  slug: string;
  name: string;
  description: string;
  kind: AdapterKind;
  /** Movements can read records out of this system. */
  reads: boolean;
  /** Movements can create, update or delete records in this system. */
  writes: boolean;
  /** Can start a movement when something happens in this system. */
  listensForEvents: boolean;
  /** `invalid`: a server whose stored manifest this release can no longer read. */
  state: 'ready' | 'invalid';
}

/** How a program uses the adapter: connect it (the line as written), listen to a run host unit by name, or neither. */
export type AdapterUse = { kind: 'connect'; line: string; placeholder: boolean } | { kind: 'listen' } | { kind: 'none' };

export interface AdapterCredential {
  id: string;
  name: string;
}

export interface AdapterDetail extends AdapterListItem {
  /** Null for a built-in. `by` is null when the creator is not stored. */
  added: { by: string | null; on: string } | null;
  use: AdapterUse;
  /** The credentials the caller may use, oldest first; null when the adapter needs none. */
  credentials: AdapterCredential[] | null;
  /** The service the credential form takes to connect it; null when this deployment offers no way. */
  connectRef: ServiceDescription['ref'] | null;
  usedBy: { id: string; name: string }[];
  /** Where an installed server is served from; null for any other kind. */
  server: { address: string; lastRead: string | null; problem: string | null } | null;
  /** `address` is the stored one, never with a query string. */
  mcp: { serverId: string; credentialCount: number; address: string } | null;
}

/** Methods that let a movement read data back out of the system. */
const READ_METHODS = ['readRecord', 'getFieldValue', 'getRelated'] as const;

const isRead = (method: string) => (READ_METHODS as readonly string[]).includes(method);
const isWrite = (method: string) => (WRITE_METHODS as readonly string[]).includes(method);

function itemOf(manifest: AdapterManifest, kind: AdapterKind): AdapterListItem {
  return {
    slug: manifest.adapterType,
    name: manifest.displayName,
    description: manifest.description ?? '',
    kind,
    reads: manifest.methods.some(isRead),
    writes: manifest.methods.some(isWrite),
    listensForEvents: manifest.supportedTriggers.length > 0,
    state: 'ready',
  };
}

const invalidItem = (row: RemoteAdapterRow): AdapterListItem => ({
  slug: row.adapter_type,
  name: row.adapter_type,
  description: '',
  kind: 'server',
  reads: false,
  writes: false,
  listensForEvents: false,
  state: 'invalid',
});

/** An adapter the pages show: a bundled one this deployment could use, or one of the team's own. */
type Listed =
  | { origin: 'bundled'; manifest: AdapterManifest }
  | { origin: 'mcp'; server: McpServer; manifest: AdapterManifest }
  | { origin: 'team'; row: RemoteAdapterRow; stored: ReturnType<typeof parseStoredManifest>; manifest: AdapterManifest | undefined };

async function listedFor(teamId: TeamId): Promise<Listed[]> {
  const bundled = listAdapterManifests()
    // The generic MCP entry is no adapter to read about: each server is its own.
    .filter((manifest) => manifest.adapterType !== MCP_ADAPTER_TYPE && bundledAdapterUsable(manifest))
    .map((manifest): Listed => ({ origin: 'bundled', manifest }));
  const team = (await listRemoteAdapters({ teamId })).flatMap((row): Listed[] => {
    const stored = parseStoredManifest(row);
    if (stored.ok && moduleKindOf(stored.manifest) === 'plugin') return [];
    return [{ origin: 'team', row, stored, manifest: stored.ok ? remoteAdapterManifest(stored.manifest) : undefined }];
  });
  // One entry per server, and only where MCP connections are switched on.
  const mcp = MCP_CONNECTIONS_ENABLED
    ? (await listMcpServers(teamId)).map((server): Listed => ({ origin: 'mcp', server, manifest: MCP_PLATFORM_MANIFEST }))
    : [];
  return [...bundled, ...mcp, ...team];
}

function listItemOf(listed: Listed): AdapterListItem {
  switch (listed.origin) {
    case 'bundled':
      return itemOf(listed.manifest, 'built-in');
    case 'mcp':
      return { ...itemOf(listed.manifest, 'mcp'), slug: mcpServerSlug(listed.server.id), name: mcpServerName(listed.server.address), description: '' };
    case 'team':
      return listed.manifest === undefined ? invalidItem(listed.row) : itemOf(listed.manifest, 'server');
    default: {
      const unreachable: never = listed;
      return unreachable;
    }
  }
}

/** The line is program text, so a module that needs a credential names the first the caller may use, or a placeholder. */
function useOf(manifest: AdapterManifest, credentials: readonly AdapterCredential[]): AdapterUse {
  const written = connectWrittenAs(manifest.adapterType);
  if (written === undefined) return { kind: 'listen' };
  const head = `${manifest.adapterType} = connect ${written}`;
  if (!needsCredential(manifest)) return { kind: 'connect', line: head, placeholder: false };
  const [first] = credentials;
  return first === undefined
    ? { kind: 'connect', line: `${head} using <credential>`, placeholder: true }
    : { kind: 'connect', line: `${head} using ${first.name}`, placeholder: false };
}

/** The service the credential form takes to connect this adapter, from those the deployment offers. */
function connectRefOf(manifest: AdapterManifest, services: readonly ServiceDescription[]): AdapterDetail['connectRef'] {
  const found = services.find(({ ref }) =>
    manifest.requiredCredentialType !== undefined
      ? ref.kind === 'type' && ref.type === manifest.requiredCredentialType
      : ref.kind === 'module' && ref.adapterType === manifest.adapterType,
  );
  return found?.ref ?? null;
}

async function addedOf(listed: Listed): Promise<AdapterDetail['added']> {
  switch (listed.origin) {
    case 'bundled':
      return null;
    case 'team':
      return { by: null, on: listed.row.created_at.toISOString() };
    case 'mcp': {
      const { createdBy, createdAt } = listed.server;
      const by = createdBy === null ? null : ((await memberLabels([createdBy])).get(createdBy) ?? null);
      return { by, on: createdAt.toISOString() };
    }
    default: {
      const unreachable: never = listed;
      return unreachable;
    }
  }
}

/** What the page's users are looked for by. A server is found by every import name any teammate gave its credentials, whoever may use them. */
async function usedByTargetOf(listed: Listed, input: { teamId: TeamId; manifest: AdapterManifest }): Promise<UsedByTarget> {
  if (listed.origin !== 'mcp') return { kind: 'adapter', adapterType: input.manifest.adapterType };
  const rows = await loadCredentialRows(input.teamId, { for: 'run' });
  const named = credentialImportNames({ rows, manifests: [input.manifest] });
  const credentialNames = Object.entries(named)
    .filter(([, entry]) => listed.server.credentialIds.includes(entry.id))
    .map(([name]) => name);
  return { kind: 'mcp', credentialNames };
}

/** The credentials the caller may use for this adapter, oldest first; for an MCP server, only those placed under it. */
async function usableCredentialsOf(listed: Listed, teamId: TeamId): Promise<AdapterCredential[]> {
  const { manifest } = listed;
  if (manifest === undefined) return [];
  const rows = await loadCredentialRows(teamId, callerAudience());
  const named = credentialImportNames({ rows, manifests: [manifest] });
  return rows.flatMap((row): AdapterCredential[] => {
    const entry = named[row.name];
    if (entry === undefined || !entry.adapters.includes(manifest.adapterType)) return [];
    if (listed.origin === 'mcp' && !listed.server.credentialIds.includes(entry.id)) return [];
    return [{ id: entry.id, name: row.name }];
  });
}

/** The entry a slug names, or null when there is none, it is hidden, or MCP connections are off. */
async function listedOfSlug(teamId: TeamId, slug: string): Promise<Listed | null> {
  if (slug.startsWith('mcp:')) {
    const serverId = mcpServerIdOfSlug(slug);
    if (serverId === null || !MCP_CONNECTIONS_ENABLED) return null;
    const server = await getMcpServer({ teamId, id: serverId });
    return server === null ? null : { origin: 'mcp', server, manifest: MCP_PLATFORM_MANIFEST };
  }
  return (await listedFor(teamId)).find((candidate) => listItemOf(candidate).slug === slug) ?? null;
}

async function detailOf(listed: Listed, teamId: TeamId): Promise<AdapterDetail> {
  const item = listItemOf(listed);
  const server: AdapterDetail['server'] =
    listed.origin === 'team'
      ? {
          address: listed.row.base_url,
          lastRead: listed.row.manifest_fetched_at?.toISOString() ?? null,
          problem: listed.stored.ok ? null : listed.stored.reason,
        }
      : null;
  const added = await addedOf(listed);
  const { manifest } = listed;
  if (manifest === undefined) {
    return { ...item, added, use: { kind: 'none' }, credentials: null, connectRef: null, usedBy: [], server, mcp: null };
  }
  const [services, credentials] = await Promise.all([connectableServices(teamId), usableCredentialsOf(listed, teamId)]);
  return {
    ...item,
    added,
    use: useOf(manifest, credentials),
    credentials: needsCredential(manifest) ? credentials : null,
    connectRef: connectRefOf(manifest, services),
    usedBy: await automationsUsing({ teamId, target: await usedByTargetOf(listed, { teamId, manifest }), audience: callerAudience() }),
    server,
    mcp:
      listed.origin === 'mcp'
        ? { serverId: listed.server.id, credentialCount: listed.server.credentialIds.length, address: listed.server.address }
        : null,
  };
}

const PROBE_TIMEOUT_MS = 8_000;

/** Whether the redirect or refusal wording names an address: only its host and path may reach the form. */
function withoutQueryStrings(message: string): string {
  return message.replace(/https?:\/\/\S+/g, (found) => mcpServerAddress(found) ?? 'an address');
}

/**
 * Whether an address opens the server with no sign-in: its tools list asked
 * for once, with no token. A server that asks for sign-in answers false; one
 * that cannot be reached, or is refused by the public-address rules, is an
 * error. Nothing returned or thrown carries the address's query string, which
 * may hold a key.
 */
async function probeMcpAddress(url: string): Promise<{ opensWithoutSignIn: boolean }> {
  if (!MCP_CONNECTIONS_ENABLED) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: MCP_DISABLED_MESSAGE });
  if (mcpServerAddress(url) === null) throw new TRPCError({ code: 'BAD_REQUEST', message: 'That is not an http(s) address.' });
  const guarded = publicFetch();
  let refusal: RefusedUrl | undefined;
  const timeLimited: typeof fetch = async (input, init) => {
    const limit = AbortSignal.timeout(PROBE_TIMEOUT_MS);
    try {
      return await guarded(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit });
    } catch (error) {
      if (error instanceof RefusedUrl) refusal = error;
      throw error;
    }
  };
  // The header is the connection's required shape, not a sign-in: it carries no secret.
  const connection = new McpConnection({ url, header: { name: 'x-listen-fire-probe', value: '1' } }, timeLimited, { retry: { attempts: 1 } });
  try {
    await connection.listTools();
    return { opensWithoutSignIn: true };
  } catch (error) {
    if (refusal !== undefined) throw new TRPCError({ code: 'BAD_REQUEST', message: withoutQueryStrings(refusal.message) });
    const said = error instanceof Error ? error.message : '';
    // The connection's own wording for the server's 401 or 403; it embeds the address, so match only this sentence at the end.
    if (/ refused the credential \(HTTP (401|403)\)\.$/.test(said)) return { opensWithoutSignIn: false };
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'The server could not be reached, or did not answer as an MCP server.' });
  }
}

const adaptersRouter = (procedure: typeof trpc.procedure) => {
  const userProcedure = sharedUserProcedure(procedure);
  const teamAdminProcedure = sharedTeamAdminProcedure(procedure);
  const teamOfCall = () => currentContext().user.teamId as TeamId;

  return trpc.router({
    list: userProcedure.query(async (): Promise<{ items: AdapterListItem[]; mcpAvailable: boolean; mayManage: boolean }> => {
      const items = (await listedFor(teamOfCall())).map(listItemOf).sort((a, b) => a.name.localeCompare(b.name));
      return { items, mcpAvailable: MCP_CONNECTIONS_ENABLED, mayManage: await isTeamAdmin(actingPrincipal()) };
    }),

    /** One adapter, or null when there is none by that name or this deployment could not use it. */
    get: userProcedure.input(z.object({ slug: z.string() })).query(async ({ input }): Promise<AdapterDetail | null> => {
      const teamId = teamOfCall();
      const listed = await listedOfSlug(teamId, input.slug);
      return listed === null ? null : detailOf(listed, teamId);
    }),

    /**
     * What one adapter offers, read live through a credential the caller may
     * use: the one picked, else the oldest. Null for an entry that is unknown,
     * hidden, or whose manifest cannot be read, and for a picked credential
     * outside the caller's usable list (another member's, another adapter's,
     * or none at all), all three the same answer.
     */
    describe: userProcedure
      .input(z.object({ slug: z.string(), credentialId: z.string().optional() }))
      .query(async ({ input }): Promise<AdapterDescription | null> => {
        const teamId = teamOfCall();
        const listed = await listedOfSlug(teamId, input.slug);
        if (listed === null || listed.manifest === undefined) return null;
        const usable = await usableCredentialsOf(listed, teamId);
        const through = input.credentialId === undefined ? usable[0] : usable.find((credential) => credential.id === input.credentialId);
        if (input.credentialId !== undefined && through === undefined) return null;
        return describeAdapter({
          teamId,
          audience: callerAudience(),
          manifest: listed.manifest,
          credentialName: through?.name ?? null,
          as: listed.origin === 'mcp' ? 'tools' : 'catalog',
        });
      }),

    /** Whether an address opens its MCP server with no sign-in, for the add form to say so. */
    probeMcpAddress: userProcedure
      .input(z.object({ url: z.string().min(1).max(2048) }))
      .mutation(({ input }) => probeMcpAddress(input.url)),

    removeMcpServer: teamAdminProcedure
      .input(z.object({ serverId: z.string().uuid() }))
      .mutation(async ({ input }): Promise<{ removed: true }> => {
        const teamId = teamOfCall();
        const server = await getMcpServer({ teamId, id: input.serverId });
        if (server === null) throw new TRPCError({ code: 'NOT_FOUND', message: 'No such MCP server.' });
        // Outside any transaction of ours: see the comment on removeMcpServer.
        const outcome = await removeMcpServer({ teamId, id: input.serverId });
        if (outcome === 'removed') return { removed: true };
        if (outcome === 'not-found') throw new TRPCError({ code: 'NOT_FOUND', message: 'No such MCP server.' });
        // Removed by someone else since the refusal: there is nothing left to count.
        const remaining = await getMcpServer({ teamId, id: input.serverId });
        if (remaining === null) throw new TRPCError({ code: 'NOT_FOUND', message: 'No such MCP server.' });
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: `${remaining.credentialIds.length} credential(s) still use this server.` });
      }),
  });
};

decidesEach('adapters', {
  list: EXEMPT.teamCatalog,
  get: { exempt: 'team catalog; the automations it names are only those the caller may read' },
  describe: { exempt: 'describes a team catalog entry through a credential the caller may use, chosen among those alone' },
  probeMcpAddress: { exempt: 'asks an address for its tools once with no token, through the public-address guard; stores nothing' },
  removeMcpServer: { exempt: 'a team admin removes an MCP server of the team catalog that no credential uses' },
});

export { adaptersRouter };
