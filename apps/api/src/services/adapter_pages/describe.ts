import type { AdapterManifest } from 'movement-engine/public/adapter';

import type { TeamId } from '../../generated/kysely/core/Team';
import type { CatalogAudience } from '../translation_graph/movement/audience';
import { describedConnectionOf, describeMovementInstance } from '../translation_graph/movement/catalog';
import { resolveStubLandings, within } from '../translation_graph/movement/describe_connection';
import { listenExample, offerOfNode, toolsOfNode, toolsOfSchema, type OfferedEvent, type OfferedRecordType, type OfferedTool } from './offer';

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

/** Each live read (the walk, then the stubs) waits this long before the page answers `failed` or goes without. */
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
  if (described.node === undefined) return { state: 'catalog', through, events: [], records: [], listenExample: null };

  const node = await resolveStubLandings({ teamId, audience, system: adapter, ...(input.credentialName !== null ? { connection: input.credentialName } : {}), node: described.node, timeoutMs: DESCRIBE_TIMEOUT_MS });
  return {
    state: 'catalog',
    through,
    ...offerOfNode({ node, methods: manifest.methods }),
    listenExample: listenExample({ unit: adapter, node, schema: described.schema }),
  };
}
