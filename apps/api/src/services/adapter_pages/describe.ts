import type { AdapterManifest } from 'movement-engine/public/adapter';

import type { TeamId } from '../../generated/kysely/core/Team';
import type { CatalogAudience } from '../translation_graph/movement/audience';
import { describedConnectionOf, describeMovementInstance } from '../translation_graph/movement/catalog';
import { resolveStubLandings, within } from '../translation_graph/movement/describe_connection';
import type { WalkedNode } from '../translation_graph/movement/walk';
import { describedPosition, eventsBelowRoot, listenExample, offerOfNode, offerOfSchema, toolsOfNode, toolsOfSchema, type OfferedEvent, type OfferedRecordType, type OfferedTool } from './offer';

/** Whether a program must name a credential to connect the adapter. */
export function needsCredential(manifest: AdapterManifest): boolean {
  return manifest.requiredCredentialType !== undefined || (manifest.declaredCredentials ?? []).length > 0;
}

type Through = { id: string; name: string };

export type AdapterDescription =
  | { state: 'needs-credential' }
  | { state: 'failed' }
  | { state: 'catalog'; through: Through | null; events: OfferedEvent[]; records: OfferedRecordType[]; listenExample: string | null }
  | { state: 'tools'; through: Through; tools: OfferedTool[] };

/** Each live read (the walk, then the stubs and the events one hop down) waits this long before the page answers `failed` or goes without. */
export const DESCRIBE_TIMEOUT_MS = 8_000;

/**
 * What the adapter offers, read live through a credential the reader may use.
 * `credentialName` is the first of those, or null when there is none.
 */
export async function describeAdapter(input: {
  teamId: TeamId;
  audience: CatalogAudience;
  manifest: AdapterManifest;
  credentialName: string | null;
  as: 'catalog' | 'tools';
}): Promise<AdapterDescription> {
  const { teamId, audience, manifest } = input;
  const adapter = manifest.adapterType;
  const credential = input.credentialName === null ? {} : { credentialName: input.credentialName };
  if (needsCredential(manifest) && input.credentialName === null) return { state: 'needs-credential' };

  const described = await within(
    describeMovementInstance({ teamId, audience, adapter, ...credential, forceRefresh: input.as === 'tools' }).catch(() => null),
    DESCRIBE_TIMEOUT_MS,
  );
  if (described === null) return { state: 'failed' };
  if (described.node === undefined && described.schema === null) return { state: 'failed' };

  const found = await describedConnectionOf({ teamId, audience, adapter, ...credential }).catch(() => undefined);
  const through = found ?? null;

  if (input.as === 'tools') {
    if (through === null) return { state: 'failed' };
    return { state: 'tools', through, tools: described.node !== undefined ? toolsOfNode(described.node) : described.schema === null ? [] : toolsOfSchema(described.schema) };
  }
  if (described.node === undefined) {
    // An adapter that does not walk (a server whose manifest offers no `edgesFrom`) is described by its schema alone.
    if (described.schema === null) return { state: 'failed' };
    return { state: 'catalog', through, ...offerOfSchema({ schema: described.schema, methods: manifest.methods }), listenExample: null };
  }

  const [node, below] = await Promise.all([
    resolveStubLandings({ teamId, audience, system: adapter, ...(input.credentialName !== null ? { connection: input.credentialName } : {}), node: described.node, timeoutMs: DESCRIBE_TIMEOUT_MS }),
    // Extra events: when they cannot be read, the page still shows the root's.
    within(eventsOneHopDown({ teamId, audience, adapter, credential, root: described.node }).catch(() => null), DESCRIBE_TIMEOUT_MS).then((events) => events ?? []),
  ]);
  const offer = offerOfNode({ node, methods: manifest.methods });
  return {
    state: 'catalog',
    through,
    events: [...offer.events, ...below],
    records: offer.records,
    listenExample: listenExample({ unit: adapter, node, schema: described.schema }),
  };
}

/**
 * The events on the types the root's collections land on (Affinity's
 * `Changes` on each record), which the root's own walk does not show: its
 * landings come without their onward edges. A walking adapter's unscoped
 * schema may leave every type undescribed, so the landing types are described
 * by name, then the types their listenable edges land on, for those events'
 * fields: a scoped read leaves a type outside its scope undescribed or out of
 * the answer altogether (an entry type, such as Affinity's change types). Both reads share one `DESCRIBE_TIMEOUT_MS`; past it the page goes without.
 */
async function eventsOneHopDown(input: {
  teamId: TeamId;
  audience: CatalogAudience;
  adapter: string;
  credential: { credentialName?: string };
  root: WalkedNode;
}): Promise<OfferedEvent[]> {
  const from = input.root.edges.flatMap((edge) => (edge.target === undefined ? [] : [{ collection: edge.name, type: edge.target.name }]));
  if (from.length === 0) return [];
  const schemaOf = async (types: string[]) => {
    const described = await describeMovementInstance({ teamId: input.teamId, audience: input.audience, adapter: input.adapter, ...input.credential, types }).catch(() => null);
    return described?.schema ?? null;
  };
  const landingTypes = [...new Set(from.map(({ type }) => type))];
  const first = await schemaOf(landingTypes);
  if (first === null) return [];
  const eventTypes = landingTypes.flatMap((type) =>
    Object.values(first.positions[type]?.edges ?? {}).flatMap((edge) => (edge.listenable === true && describedPosition(first, edge.target) === null ? [edge.target] : [])),
  );
  const schema = eventTypes.length === 0 ? first : ((await schemaOf([...new Set([...landingTypes, ...eventTypes])])) ?? first);
  return eventsBelowRoot({ schema, from });
}
