// The saved automations a refresh or a removal of a module would break:
// each one that uses the module is checked as saved and again with the
// module's manifest replaced (or removed), and what the second check finds
// that the first did not is what the change would break.

import { isCurrent } from '@listen-fire/language-versions';

import type { TeamId } from '../../../../generated/kysely/core/Team';

import { readableIds } from '../../../access/decide';
import { validateMovementForTeam } from '../../movement/authoring';
import type { CatalogAudience } from '../../movement/audience';
import { listMovementRows, type MovementRow } from '../../movement/store';
import type { RemoteAdapterManifestFile } from './manifest';

export interface Dependents {
  /** The automations the change would break, named only when the caller may read them. */
  breaking: { id: string; name: string; errors: string[] }[];
  /** Breaking automations the caller may not read: counted, never named. */
  hiddenBreaking: number;
  /** How many saved automations use the module, whether or not they break. */
  checked: number;
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Whether a program uses the module: its connection `#slug` is named in any
 *  release; its plugin package is a current release's alone. */
function usesModule(row: MovementRow, input: { slug: string; packageTag: string | null }): boolean {
  if (new RegExp(`(?<![\\w-])#${escaped(input.slug)}(?![\\w-])`).test(row.source)) return true;
  return input.packageTag !== null && isCurrent(row.languageVersion) && row.source.includes(`\`${input.packageTag}\``);
}

async function errorsOf(row: MovementRow, teamId: TeamId, moduleOverride?: { slug: string; manifest: RemoteAdapterManifestFile | null }) {
  // A saved automation runs as itself, seeing every connection its team holds,
  // so the verdict does not depend on who asks.
  const validation = await validateMovementForTeam({
    teamId,
    source: row.source,
    audience: { for: 'run' },
    languageVersion: row.languageVersion,
    ...(moduleOverride !== undefined ? { moduleOverride } : {}),
  });
  return validation.diagnostics.filter((diagnostic) => diagnostic.severity === 'error').map((diagnostic) => ({ code: diagnostic.code, message: diagnostic.message }));
}

const keyOf = (error: { code: string; message: string }) => `${error.code}\u0000${error.message}`;

export async function dependentAutomations(input: {
  teamId: TeamId;
  slug: string;
  packageTag: string | null;
  /** What the module would be: the manifest a refresh would store, or null for a removal. */
  proposed: RemoteAdapterManifestFile | null;
  audience: CatalogAudience;
}): Promise<Dependents> {
  const rows = (await listMovementRows(input.teamId)).filter((row) => usesModule(row, input));
  const readable = input.audience.for === 'run' ? undefined : await readableIds(input.audience.for, { thing: 'automation', teamIds: [input.teamId] });
  const breaking: Dependents['breaking'] = [];
  let hiddenBreaking = 0;
  for (const row of rows) {
    const before = new Set((await errorsOf(row, input.teamId)).map(keyOf));
    const fresh = (await errorsOf(row, input.teamId, { slug: input.slug, manifest: input.proposed })).filter((error) => !before.has(keyOf(error)));
    if (fresh.length === 0) continue;
    if (readable === undefined || readable.has(row.id)) breaking.push({ id: row.id, name: row.name, errors: fresh.map((error) => error.message) });
    else hiddenBreaking += 1;
  }
  return { breaking, hiddenBreaking, checked: rows.length };
}
