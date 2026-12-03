// The plugins a team's installed modules serve, as the catalog, the run and
// the handbook read them, and the call of one on its server. A team plugin is
// keyed by its package (`@acme/words/initials`); a bare name finds it only as
// the language finds any plugin, and a team plugin never shares a name with
// one the team already sees, so it can never take a name a bundled plugin
// answers to.

import { LRUCache } from 'lru-cache';
import { pluginKey, type PluginSpec } from 'movement-lang';
import { pluginProgramName } from 'movement-engine/public/plugins';
import { RemoteProtocolError, RemoteResponseShapeError } from 'movement-engine/public/adapter';
import { isBudgetExhausted } from 'movement-engine/public/models';

import type { WirePluginResultShape } from 'engine-contracts';

import type { TeamId } from '../../../../generated/kysely/core/Team';

import { remoteAdapterFor, type AddressCheckOptions } from '../resolve';
import { RemoteAdapterManifestFile } from './manifest';
import { isReservedPackage } from './module_checks';
import { platformPluginProgramNames } from './platform_plugin_names';
import { pluginSpecsRefusal, teamPluginSpecsOf } from './plugin_specs_check';
import { listRemoteAdapters, type RemoteAdapterRow } from './store';

/** A module's manifest as it would be, in place of what is stored: what a
 *  refresh would store, or null for the module removed. */
export type ModuleOverride = { slug: string; manifest: RemoteAdapterManifestFile | null };

/** The install a team plugin is called through. */
export interface TeamPluginOwner {
  slug: string;
  /** The name the module's server answers to, which a program's spelling may not be (`is-short`). */
  wireName: string;
  pure: boolean;
  /** The server it is called at, named when a call fails. */
  baseUrl: string;
}

export interface TeamPluginPackage {
  slug: string;
  package: string;
  description: string | null;
  baseUrl: string;
  /** When the manifest was read from the server; null for one typed by hand. */
  fetchedAt: Date | null;
  specs: Record<string, PluginSpec>;
}

export interface TeamPluginSet {
  /** Keyed `pluginKey(package, programName)`. */
  specs: Record<string, PluginSpec>;
  owners: ReadonlyMap<string, TeamPluginOwner>;
  packages: TeamPluginPackage[];
  /** Packages left out, each with why. */
  skipped: SkippedPackage[];
}

export interface SkippedPackage {
  slug: string;
  package: string;
  /** `specs-refused`: this release's checker cannot read its specs.
   *  `package-held`: an earlier module (by slug) already serves the package.
   *  `package-reserved`: the tag is Listen-Fire's own (a row stored by hand
   *  skipped the install's check).
   *  `name-taken`: a plugin's program name is one the platform or an earlier
   *  module already serves, which would make its bare import ambiguous. */
  kind: 'specs-refused' | 'package-held' | 'package-reserved' | 'name-taken';
  reason: string;
}

/** A team module as the catalog reads it: its stored row, or the override's manifest. */
interface ReadModule {
  slug: string;
  manifest: unknown;
  row: RemoteAdapterRow | null;
}

/** The team's modules with `override` applied: its manifest replaces the
 *  stored one of its slug, null removes it, and a slug not stored is added. */
export function modulesUnder(rows: readonly RemoteAdapterRow[], override: ModuleOverride | undefined): ReadModule[] {
  const modules = rows.flatMap((row): ReadModule[] => {
    if (override === undefined || row.adapter_type !== override.slug) return [{ slug: row.adapter_type, manifest: row.manifest, row }];
    return override.manifest === null ? [] : [{ slug: override.slug, manifest: override.manifest, row: null }];
  });
  if (override !== undefined && override.manifest !== null && !rows.some((row) => row.adapter_type === override.slug)) {
    modules.push({ slug: override.slug, manifest: override.manifest, row: null });
  }
  return modules;
}

// The checker's verdict on a stored row's specs changes only when the row does.
const refusals = new LRUCache<string, { refusal: string | undefined }>({ max: 1000 });

/** The checker's refusal, or the reason it threw: one package's specs must
 *  never fail the read of the team's others. */
function refusalNamed(specs: Record<string, PluginSpec>): string | undefined {
  try {
    return pluginSpecsRefusal(specs);
  } catch (error) {
    return `the check failed (${error instanceof Error ? error.message : String(error)})`;
  }
}

function refusalOf(specs: Record<string, PluginSpec>, row: RemoteAdapterRow | null): string | undefined {
  if (row === null) return refusalNamed(specs);
  const key = `${row.id}:${row.updated_at.toISOString()}`;
  const known = refusals.get(key);
  if (known !== undefined) return known.refusal;
  const refusal = refusalNamed(specs);
  refusals.set(key, { refusal });
  return refusal;
}

/** The plugins `rows` serve. A stored manifest that does not parse is the
 *  adapter catalog's to note (`team_manifests`); one whose specs this
 *  release's checker refuses is skipped, with why. A package an earlier
 *  module already serves is skipped too: a key names one install. */
export function teamPluginSetOf(rows: readonly RemoteAdapterRow[], options: { override?: ModuleOverride } = {}): TeamPluginSet {
  const specs: Record<string, PluginSpec> = {};
  const owners = new Map<string, TeamPluginOwner>();
  const packages: TeamPluginPackage[] = [];
  const skipped: SkippedPackage[] = [];
  // Program names in use, with who serves them; the platform keeps its names.
  const taken = new Map<string, string>();
  for (const name of platformPluginProgramNames()) taken.set(name, "Listen-Fire's own plugins");
  for (const module of modulesUnder(rows, options.override)) {
    const parsed = RemoteAdapterManifestFile.safeParse(module.manifest);
    if (!parsed.success || parsed.data.plugins === undefined) continue;
    const manifest = parsed.data;
    const declared = parsed.data.plugins;
    if (isReservedPackage(declared.package)) {
      skipped.push({ slug: module.slug, package: declared.package, kind: 'package-reserved', reason: "only Listen-Fire's own plugins may use it" });
      continue;
    }
    const holder = packages.find((held) => held.package === declared.package);
    if (holder !== undefined) {
      skipped.push({ slug: module.slug, package: declared.package, kind: 'package-held', reason: `your module "${holder.slug}" already serves it` });
      continue;
    }
    const clash = declared.plugins
      .map((plugin) => ({ name: pluginProgramName(plugin.name), holder: taken.get(pluginProgramName(plugin.name)) }))
      .find((entry) => entry.holder !== undefined);
    if (clash !== undefined) {
      skipped.push({
        slug: module.slug,
        package: declared.package,
        kind: 'name-taken',
        reason: `its plugin "${clash.name}" is already served by ${clash.holder}; rename it on the server`,
      });
      continue;
    }
    const packageSpecs = teamPluginSpecsOf(declared);
    const refusal = refusalOf(packageSpecs, module.row);
    if (refusal !== undefined) {
      skipped.push({ slug: module.slug, package: declared.package, kind: 'specs-refused', reason: refusal });
      continue;
    }
    Object.assign(specs, packageSpecs);
    for (const plugin of declared.plugins) {
      taken.set(pluginProgramName(plugin.name), `your module "${module.slug}"`);
      owners.set(pluginKey(declared.package, pluginProgramName(plugin.name)), {
        slug: module.slug,
        wireName: plugin.name,
        pure: plugin.spec.pure === true,
        baseUrl: manifest.baseUrl,
      });
    }
    packages.push({
      slug: module.slug,
      package: declared.package,
      description: manifest.description ?? null,
      baseUrl: manifest.baseUrl,
      fetchedAt: module.row?.manifest_fetched_at ?? null,
      specs: packageSpecs,
    });
  }
  return { specs, owners, packages, skipped };
}

// Kept briefly, not until told: an install in another process (a worker, a
// second API instance) cannot tell this one to forget.
const teamSets = new LRUCache<string, Promise<TeamPluginSet>>({ max: 500, ttl: 30_000 });

/** The team's plugins, read once a while; with `override`, read now and not kept. */
export function teamPluginSet(teamId: TeamId, options: { override?: ModuleOverride } = {}): Promise<TeamPluginSet> {
  if (options.override !== undefined) {
    return listRemoteAdapters({ teamId }).then((rows) => teamPluginSetOf(rows, options));
  }
  const cached = teamSets.get(teamId);
  if (cached !== undefined) return cached;
  const reading = listRemoteAdapters({ teamId }).then((rows) => teamPluginSetOf(rows));
  teamSets.set(teamId, reading);
  reading.catch(() => {
    if (teamSets.get(teamId) === reading) teamSets.delete(teamId);
  });
  return reading;
}

/** Forget the team's plugins, after its modules changed. */
export function forgetTeamPlugins(teamId: TeamId): void {
  teamSets.delete(teamId);
}

/** A team plugin's call that did not answer: its server could not be reached,
 *  refused it, or took too long. Unlike a bundled plugin's throw, which a run
 *  reads as no enrichment, this fails the step, naming the plugin and its
 *  server. */
export class TeamPluginFailed extends Error {
  constructor(input: { key: string; baseUrl: string; reason: string; cause?: unknown }) {
    super(`Plugin \`${input.key}\` (served by ${input.baseUrl}) failed: ${input.reason}`, { cause: input.cause });
    this.name = 'TeamPluginFailed';
  }

  /** Whether the server answered and refused (it declared a bad request, or
   *  its answer is not the wire's shape), as against not answering at all:
   *  asking again would get the same refusal. */
  get refusedByServer(): boolean {
    return (
      (this.cause instanceof RemoteProtocolError && this.cause.error.code === 'bad_request') ||
      this.cause instanceof RemoteResponseShapeError
    );
  }
}

/**
 * One call of a team plugin on its module's server, through the engine's
 * remote client. The engine's client takes no abort signal, so a call past
 * `timeoutMs` is abandoned rather than cancelled: the server may still finish
 * it, and its answer is dropped.
 */
export async function invokeTeamPlugin(
  input: {
    teamId: TeamId;
    key: string;
    owner: TeamPluginOwner;
    config: Record<string, unknown>;
    extractedContext: Record<string, unknown>;
    timeoutMs: number;
  },
  options: AddressCheckOptions = {},
): Promise<WirePluginResultShape> {
  const { teamId, key, owner, config, extractedContext, timeoutMs } = input;
  let timer: NodeJS.Timeout | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`it didn't answer within ${timeoutMs / 1000} seconds`)), timeoutMs);
  });
  const call = async () => {
    const adapter = await remoteAdapterFor({ slug: owner.slug, teamId }, options);
    return adapter.invokePlugin({ name: owner.wireName, config, extractedContext });
  };
  try {
    return await Promise.race([call(), timedOut]);
  } catch (error) {
    if (isBudgetExhausted(error)) throw error;
    throw new TeamPluginFailed({ key, baseUrl: owner.baseUrl, reason: error instanceof Error ? error.message : String(error), cause: error });
  } finally {
    clearTimeout(timer);
  }
}
