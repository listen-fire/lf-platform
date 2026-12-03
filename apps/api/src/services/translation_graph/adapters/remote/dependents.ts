// The saved automations a refresh or a removal of a module would break:
// each one that uses the module is checked as saved and again with the
// module's manifest replaced (or removed), and what the second check finds
// that the first did not is what the change would break.

import { isDeepStrictEqual } from 'node:util';

import { isCurrent } from '@listen-fire/language-versions';
import { findPlugin, parseProgram, type PluginSpec, type Program } from 'movement-lang';

import type { TeamId } from '../../../../generated/kysely/core/Team';

import { readableIds } from '../../../access/decide';
import { validateMovementForTeam } from '../../movement/authoring';
import type { CatalogAudience } from '../../movement/audience';
import { listMovementRows, type MovementRow } from '../../movement/store';
import type { ModuleOverride } from './team_plugins';
import type { RemoteAdapterManifestFile } from './manifest';
import { teamPluginSpecsOf } from './plugin_specs_check';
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

/** The plugins the module serves, as stored and as proposed: what a program
 *  may import of it now, and what it would import after the change. */
interface ServedPlugins {
  packages: ReadonlySet<string>;
  /** Keyed as the catalog keys them, so a bare name is found as the language finds it. */
  specs: Record<string, PluginSpec>;
}

function servedPlugins(manifests: readonly (RemoteAdapterManifestFile | undefined)[]): ServedPlugins {
  const declared = manifests.flatMap((manifest) => (manifest?.plugins !== undefined ? [manifest.plugins] : []));
  return {
    packages: new Set(declared.map((plugins) => plugins.package)),
    specs: Object.assign({}, ...declared.map((plugins) => teamPluginSpecsOf(plugins))),
  };
}

/** Whether a program imports one of `served`: its package, or one of its
 *  plugins by the bare name the language resolves to it. */
function importsServed(program: Program, served: ServedPlugins): boolean {
  return program.statements.some(
    (statement) =>
      statement.kind === 'import' &&
      statement.source.kind === 'builtin' &&
      statement.source.namespace === 'plugins' &&
      statement.names.some((imported) => served.packages.has(imported.name) || findPlugin(served.specs, imported.name) !== undefined),
  );
}

/** Whether a program uses the module: its connection `#slug` is named in any
 *  release; its plugins are a current release's alone. A program that does not
 *  parse fails its check before and after alike, so it cannot newly break. */
function usesModule(row: MovementRow, input: { slug: string; served: ServedPlugins }): boolean {
  if (new RegExp(`(?<![\\w-])#${escaped(input.slug)}(?![\\w-])`).test(row.source)) return true;
  if (input.served.packages.size === 0 || !isCurrent(row.languageVersion)) return false;
  let program: Program;
  try {
    program = parseProgram(row.source);
  } catch {
    return false;
  }
  return importsServed(program, input.served);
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
  /** What the module would be: the manifest a refresh would store, or null for a removal. */
  proposed: RemoteAdapterManifestFile | null;
  audience: CatalogAudience;
}): Promise<Dependents> {
  const row = await getRemoteAdapter({ teamId: input.teamId, adapterType: input.slug });
  const parsed = row === null ? undefined : parseStoredManifest(row);
  const stored = parsed?.ok === true ? parsed.manifest : undefined;
  const served = servedPlugins([stored, input.proposed ?? undefined]);
  const rows = (await listMovementRows(input.teamId)).filter((movement) => usesModule(movement, { slug: input.slug, served }));
  const readable = input.audience.for === 'run' ? undefined : await readableIds(input.audience.for, { thing: 'automation', teamIds: [input.teamId] });
  // A carried release's checker sees a module's existence only, so a change short of removal is one it cannot judge.
  const changed = input.proposed !== null && (stored === undefined || !isDeepStrictEqual(stored, input.proposed));
  const breaking: Dependents['breaking'] = [];
  const unverified: Dependents['unverified'] = [];
  let hiddenBreaking = 0;
  let hiddenUnverified = 0;
  for (const movement of rows) {
    const named = readable === undefined || readable.has(movement.id);
    const before = new Set((await errorsOf(movement, input.teamId)).map(keyOf));
    const fresh = (await errorsOf(movement, input.teamId, { slug: input.slug, manifest: input.proposed })).filter((error) => !before.has(keyOf(error)));
    if (fresh.length > 0) {
      if (named) breaking.push({ id: movement.id, name: movement.name, errors: fresh.map((error) => error.message) });
      else hiddenBreaking += 1;
    } else if (changed && !isCurrent(movement.languageVersion)) {
      if (named) unverified.push({ id: movement.id, name: movement.name });
      else hiddenUnverified += 1;
    }
  }
  return { breaking, hiddenBreaking, unverified, hiddenUnverified, checked: rows.length };
}
