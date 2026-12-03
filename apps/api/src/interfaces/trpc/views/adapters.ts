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
import { z } from 'zod';

import type { TeamId } from '../../../generated/kysely/core/Team';

import { currentContext } from '../../../services/context';
import { connectableServices, type ServiceDescription } from '../../../services/credentials/service_description';
import { needsCredential } from '../../../services/adapter_pages/describe';
import { bundledAdapterUsable } from '../../../services/usable_built_ins';
import { connectWrittenAs } from '../../../services/translation_graph/adapters/builtin_modules';
import { MCP_CONNECTIONS_ENABLED } from '../../../services/translation_graph/adapters/mcp/enabled';
import { moduleKindOf } from '../../../services/translation_graph/adapters/remote/module_checks';
import { remoteAdapterManifest } from '../../../services/translation_graph/adapters/remote/manifest';
import { listRemoteAdapters, parseStoredManifest, type RemoteAdapterRow } from '../../../services/translation_graph/adapters/remote/store';
import { listAdapterManifests } from '../../../services/translation_graph/adapters/registry';
import { callerAudience } from '../../../services/translation_graph/movement/audience';
import { loadCredentialRows } from '../../../services/translation_graph/movement/catalog';
import { EXEMPT, decidesEach } from '../../access_route';
import { actingPrincipal, isTeamAdmin, userProcedure as sharedUserProcedure } from '../procedures';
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
  mcp: { serverId: string; credentialCount: number } | null;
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
  return [...bundled, ...team];
}

function listItemOf(listed: Listed): AdapterListItem {
  if (listed.origin === 'bundled') return itemOf(listed.manifest, 'built-in');
  return listed.manifest === undefined ? invalidItem(listed.row) : itemOf(listed.manifest, 'server');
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

async function detailOf(listed: Listed, teamId: TeamId): Promise<AdapterDetail> {
  const item = listItemOf(listed);
  const server: AdapterDetail['server'] =
    listed.origin === 'bundled'
      ? null
      : {
          address: listed.row.base_url,
          lastRead: listed.row.manifest_fetched_at?.toISOString() ?? null,
          problem: listed.stored.ok ? null : listed.stored.reason,
        };
  const added: AdapterDetail['added'] = listed.origin === 'bundled' ? null : { by: null, on: listed.row.created_at.toISOString() };
  const { manifest } = listed;
  if (manifest === undefined) {
    return { ...item, added, use: { kind: 'none' }, credentials: null, connectRef: null, usedBy: [], server, mcp: null };
  }
  const [services, rows] = await Promise.all([connectableServices(teamId), loadCredentialRows(teamId, callerAudience())]);
  const named = credentialImportNames({ rows, manifests: [manifest] });
  const credentials = rows.flatMap((row): AdapterCredential[] => {
    const entry = named[row.name];
    return entry !== undefined && entry.adapters.includes(manifest.adapterType) ? [{ id: entry.id, name: row.name }] : [];
  });
  return {
    ...item,
    added,
    use: useOf(manifest, credentials),
    credentials: needsCredential(manifest) ? credentials : null,
    connectRef: connectRefOf(manifest, services),
    usedBy: [],
    server,
    mcp: null,
  };
}

const adaptersRouter = (procedure: typeof trpc.procedure) => {
  const userProcedure = sharedUserProcedure(procedure);
  const teamOfCall = () => currentContext().user.teamId as TeamId;

  return trpc.router({
    list: userProcedure.query(async (): Promise<{ items: AdapterListItem[]; mcpAvailable: boolean; mayManage: boolean }> => {
      const items = (await listedFor(teamOfCall())).map(listItemOf).sort((a, b) => a.name.localeCompare(b.name));
      return { items, mcpAvailable: MCP_CONNECTIONS_ENABLED, mayManage: await isTeamAdmin(actingPrincipal()) };
    }),

    /** One adapter, or null when there is none by that name or this deployment could not use it. */
    get: userProcedure.input(z.object({ slug: z.string() })).query(async ({ input }): Promise<AdapterDetail | null> => {
      const teamId = teamOfCall();
      const listed = (await listedFor(teamId)).find((candidate) => listItemOf(candidate).slug === input.slug);
      return listed === undefined ? null : detailOf(listed, teamId);
    }),
  });
};

decidesEach('adapters', {
  list: EXEMPT.teamCatalog,
  get: { exempt: 'team catalog; the automations it names are only those the caller may read' },
});

export { adaptersRouter };
