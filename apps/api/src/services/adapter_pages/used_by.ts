// The saved automations an adapter's page lists as using it: those whose
// source connects it, and those whose listen is heard through it.

import { MCP_ADAPTER_TYPE } from '@listen-fire/mcp/manifest';

import type { TeamId } from '../../generated/kysely/core/Team';

import { getAutomationsQb } from '../../lib/kysely';
import { readableIds } from '../access/decide';
import { resolveAdapterSlug } from '../translation_graph/adapters/registry';
import type { CatalogAudience } from '../translation_graph/movement/audience';
import { constructionsOf } from '../translation_graph/movement/catalog';
import { listMovementRows, notLeftover } from '../translation_graph/movement/store';

/** What a page's users are looked for by: an adapter's key, or an MCP server by the credentials placed under it. */
export type UsedByTarget = { kind: 'adapter'; adapterType: string } | { kind: 'mcp'; credentialNames: readonly string[] };

/** Whether `source` connects the target. */
export function sourceUses(source: string, target: UsedByTarget): boolean {
  return constructionsOf(source).some((ref) => {
    switch (target.kind) {
      case 'adapter':
        return ref.adapter === target.adapterType;
      case 'mcp':
        return ref.adapter === MCP_ADAPTER_TYPE && ref.credential !== undefined && target.credentialNames.includes(ref.credential);
      default: {
        const unreachable: never = target;
        return unreachable;
      }
    }
  });
}

/** The readable saved automations that connect or listen to the target, once each, by name. */
export async function automationsUsing(input: {
  teamId: TeamId;
  target: UsedByTarget;
  audience: CatalogAudience;
}): Promise<{ id: string; name: string }[]> {
  const { teamId, target, audience } = input;
  const movements = await listMovementRows(teamId);
  const using = new Set(movements.filter((movement) => sourceUses(movement.source, target)).map((movement) => movement.id));
  if (target.kind === 'adapter') {
    const listens = await getAutomationsQb(['trigger'])
      .selectFrom('trigger')
      .where('team_id', '=', teamId)
      .where('movement_id', 'is not', null)
      .where(notLeftover)
      .select(['kind', 'movement_id'])
      .execute();
    for (const listen of listens) {
      if (listen.movement_id !== null && resolveAdapterSlug(listen.kind) === target.adapterType) using.add(String(listen.movement_id));
    }
  }
  const readable = audience.for === 'run' ? undefined : await readableIds(audience.for, { thing: 'automation', teamIds: [teamId] });
  return movements
    .filter((movement) => using.has(movement.id) && (readable === undefined || readable.has(movement.id)))
    .map((movement) => ({ id: movement.id, name: movement.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
