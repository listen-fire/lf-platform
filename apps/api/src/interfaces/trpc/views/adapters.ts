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
import { z } from 'zod';

import type { TeamId } from '../../../generated/kysely/core/Team';

import { currentContext } from '../../../services/context';
import { connectableServices, type ServiceDescription } from '../../../services/credentials/service_description';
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

export interface AdapterListItem {
  slug: string;
  name: string;
  description: string;
  origin: 'bundled' | 'team';
  /** Movements can read records out of this system. */
  reads: boolean;
  /** Movements can create, update or delete records in this system. */
  writes: boolean;
  /** Can start a movement when something happens in this system. */
  listensForEvents: boolean;
  /** `invalid`: a team module whose stored manifest this release can no longer read. */
  state: 'ready' | 'invalid';
}

export interface AdapterDetail extends AdapterListItem {
  /** How a program connects it, as written (`acme_crm = connect #acme_crm`); null for a run host unit. */
  connectLine: string | null;
  /** Why there is no connect line, when the module needs a connection the caller has none of; null otherwise. */
  connectLineMissing: string | null;
  triggers: string[];
  /** The methods that change records in the system. */
  actions: string[];
  connectType: string | null;
  /** The service the credential form takes to connect it; null when this deployment offers no way. */
  connectRef: ServiceDescription['ref'] | null;
  /** The names of the team's connections to it that the caller may use. */
  connections: string[];
  /** Where a team's module is served from; null for a bundled adapter. */
  team: { baseUrl: string; fetchedAt: string | null; invalidReason: string | null } | null;
}

/** Methods that let a movement read data back out of the system. */
const READ_METHODS = ['readRecord', 'getFieldValue', 'getRelated'] as const;

const isRead = (method: string) => (READ_METHODS as readonly string[]).includes(method);
const isWrite = (method: string) => (WRITE_METHODS as readonly string[]).includes(method);

function itemOf(manifest: AdapterManifest, origin: AdapterListItem['origin']): AdapterListItem {
  return {
    slug: manifest.adapterType,
    name: manifest.displayName,
    description: manifest.description ?? '',
    origin,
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
  origin: 'team',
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
    .filter((manifest) => bundledAdapterUsable(manifest))
    .map((manifest): Listed => ({ origin: 'bundled', manifest }));
  const team = (await listRemoteAdapters({ teamId })).flatMap((row): Listed[] => {
    const stored = parseStoredManifest(row);
    if (stored.ok && moduleKindOf(stored.manifest) === 'plugin') return [];
    return [{ origin: 'team', row, stored, manifest: stored.ok ? remoteAdapterManifest(stored.manifest) : undefined }];
  });
  return [...bundled, ...team];
}

function listItemOf(listed: Listed): AdapterListItem {
  if (listed.origin === 'bundled') return itemOf(listed.manifest, 'bundled');
  return listed.manifest === undefined ? invalidItem(listed.row) : itemOf(listed.manifest, 'team');
}

const needsConnection = (manifest: AdapterManifest) => manifest.requiredCredentialType !== undefined || (manifest.declaredCredentials ?? []).length > 0;

/** The line is program text, so a module that needs a connection gets one only when the caller has a connection to name. */
function connectLineOf(manifest: AdapterManifest, connections: readonly string[]): Pick<AdapterDetail, 'connectLine' | 'connectLineMissing'> {
  const written = connectWrittenAs(manifest.adapterType);
  if (written === undefined) return { connectLine: null, connectLineMissing: null };
  const head = `${manifest.adapterType} = connect ${written}`;
  if (!needsConnection(manifest)) return { connectLine: head, connectLineMissing: null };
  const [first] = connections;
  if (first !== undefined) return { connectLine: `${head} using ${first}`, connectLineMissing: null };
  return { connectLine: null, connectLineMissing: 'No connection to this adapter that you may use yet; connect one first, then name it in the using clause.' };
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
  const team: AdapterDetail['team'] =
    listed.origin === 'bundled'
      ? null
      : {
          baseUrl: listed.row.base_url,
          fetchedAt: listed.row.manifest_fetched_at?.toISOString() ?? null,
          invalidReason: listed.stored.ok ? null : listed.stored.reason,
        };
  const { manifest } = listed;
  if (manifest === undefined) {
    return { ...item, connectLine: null, connectLineMissing: null, triggers: [], actions: [], connectType: null, connectRef: null, connections: [], team };
  }
  const [services, rows] = await Promise.all([connectableServices(teamId), loadCredentialRows(teamId, callerAudience())]);
  const named = credentialImportNames({ rows, manifests: [manifest] });
  const connections = Object.entries(named).flatMap(([name, connection]) => (connection.adapters.includes(manifest.adapterType) ? [name] : []));
  return {
    ...item,
    ...connectLineOf(manifest, connections),
    triggers: [...manifest.supportedTriggers],
    actions: manifest.methods.filter(isWrite),
    connectType: manifest.requiredCredentialType ?? null,
    connectRef: connectRefOf(manifest, services),
    connections,
    team,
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
  get: EXEMPT.teamCatalog,
});

export { adaptersRouter };
