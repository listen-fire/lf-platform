// The saved automations a refresh or a removal of a module would break:
// each one that uses the module is checked as saved and again with the
// module's manifest replaced (or removed), and what the second check finds
// that the first did not is what the change would break.

import { isDeepStrictEqual } from 'node:util';

import { isCurrent } from '@listen-fire/language-versions';

import type { TeamId } from '../../../../generated/kysely/core/Team';

import { readableIds } from '../../../access/decide';
import { validateMovementForTeam } from '../../movement/authoring';
import type { CatalogAudience } from '../../movement/audience';
import { listMovementRows, type MovementRow } from '../../movement/store';
import type { ModuleOverride } from './team_plugins';
import type { RemoteAdapterManifestFile } from './manifest';
import { getRemoteAdapter, parseStoredManifest } from './store';

export interface Dependents {
  /** The automations the change would break, named only when the caller may read them. */
  breaking: { id: string; name: string; errors: string[] }[];
  /** Breaking automations the caller may not read: counted, never named. */
  hiddenBreaking: number;
  /** Automations a carried release pins that the check found no break in, but whose release's checker cannot
   *  see a changed module's methods or triggers (it sees only that the module exists): not known to be safe.
   *  Named only when the caller may read them. */
  unverified: { id: string; name: string }[];
  /** Unverified automations the caller may not read: counted, never named. */
  hiddenUnverified: number;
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

/** Whether a refresh would change the module as stored: a carried release's checker sees a module's
 *  existence only, so a change short of removal is one it cannot judge. */
async function changesStored(input: { teamId: TeamId; slug: string; proposed: RemoteAdapterManifestFile | null }): Promise<boolean> {
  if (input.proposed === null) return false;
  const row = await getRemoteAdapter({ teamId: input.teamId, adapterType: input.slug });
  const stored = row === null ? undefined : parseStoredManifest(row);
  return stored === undefined || !stored.ok || !isDeepStrictEqual(stored.manifest, input.proposed);
}

async function errorsOf(row: MovementRow, teamId: TeamId, moduleOverride?: ModuleOverride) {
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
  const changed = await changesStored(input);
  const breaking: Dependents['breaking'] = [];
  const unverified: Dependents['unverified'] = [];
  let hiddenBreaking = 0;
  let hiddenUnverified = 0;
  for (const row of rows) {
    const named = readable === undefined || readable.has(row.id);
    const before = new Set((await errorsOf(row, input.teamId)).map(keyOf));
    const fresh = (await errorsOf(row, input.teamId, { slug: input.slug, manifest: input.proposed })).filter((error) => !before.has(keyOf(error)));
    if (fresh.length > 0) {
      if (named) breaking.push({ id: row.id, name: row.name, errors: fresh.map((error) => error.message) });
      else hiddenBreaking += 1;
    } else if (changed && !isCurrent(row.languageVersion)) {
      if (named) unverified.push({ id: row.id, name: row.name });
      else hiddenUnverified += 1;
    }
  }
  return { breaking, hiddenBreaking, unverified, hiddenUnverified, checked: rows.length };
}
