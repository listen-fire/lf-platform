// What this release's checker makes of the plugin specs a module server
// declares. A module's specs go into the catalog every automation of the team
// is checked against, so one the checker cannot read must be refused at
// install, where its author is told, not found later as every check failing.

import { EMPTY_CATALOG_SNAPSHOT, LANGUAGE_VERSION, RustCheckRefused, checkSourceInRust, pluginKey, type PluginSpec } from 'movement-lang';
import { WirePluginSpec, type WireManifestResultShape } from 'engine-contracts';
import { pluginSpecsOfManifest } from 'module-kit/manifest';

/** The plugins as the checker's catalog lists them: keyed `pluginKey(package,
 *  programName)`, each spec tagged with its package and its program name. */
export function teamPluginSpecsOf(plugins: WireManifestResultShape['plugins']): Record<string, PluginSpec> {
  if (plugins === undefined) return {};
  return Object.fromEntries(
    Object.entries(pluginSpecsOfManifest({ plugins })).map(([programName, spec]): [string, PluginSpec] => [
      pluginKey(plugins.package, programName),
      { ...spec, package: plugins.package, name: programName },
    ]),
  );
}

/** Why this release's checker cannot read `specs`, or undefined. The module's
 *  specs alone are checked, as a catalog of nothing else, so the verdict is
 *  the specs' and no other module's. */
export function pluginSpecsRefusal(specs: Record<string, PluginSpec>): string | undefined {
  try {
    checkSourceInRust('', { ...EMPTY_CATALOG_SNAPSHOT, plugins: specs }, { languageVersion: LANGUAGE_VERSION });
    return undefined;
  } catch (error) {
    // A refusal at a place in the source is the empty source's own; one at no
    // place is the snapshot refused.
    if (error instanceof RustCheckRefused && error.loc === undefined) return error.message;
    throw error;
  }
}

/** The members of a plugin spec this release's wire reads: the wire schema
 *  drops any other, so a spec carrying one would be installed with it gone. */
const KNOWN_SPEC_MEMBERS: ReadonlySet<string> = new Set(Object.keys(WirePluginSpec.shape));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The top level spec members in a raw manifest's `plugins` that this release
 *  does not know, by plugin and name, read before the schema strips them. */
export function unknownSpecMembers(rawManifest: unknown): string[] {
  if (!isRecord(rawManifest) || !isRecord(rawManifest.plugins) || !Array.isArray(rawManifest.plugins.plugins)) return [];
  return rawManifest.plugins.plugins.flatMap((plugin: unknown) => {
    if (!isRecord(plugin) || !isRecord(plugin.spec)) return [];
    const name = typeof plugin.name === 'string' ? plugin.name : '?';
    return Object.keys(plugin.spec)
      .filter((member) => !KNOWN_SPEC_MEMBERS.has(member))
      .map((member) => `${name}.${member}`);
  });
}
