/**
 * tRPC surface for the Plugins pages: the packages of plugins a movement can
 * import (``import { `@lf/web` as web } from plugins``). Two kinds appear side
 * by side: the platform's bundled packages (a plugin that needs a provider this
 * deployment has not set up is left out, `bundledPluginUsable`), and the
 * packages the team's own modules serve. A team package this release cannot
 * read is still listed, as unreadable, with why.
 */

import { pluginProgramNameOf, type PluginSpec } from 'movement-lang';
import { pluginName } from 'movement-lang/parser/surface';
import { z } from 'zod';

import type { TeamId } from '../../../generated/kysely/core/Team';

import { currentContext } from '../../../services/context';
import { bundledPluginUsable } from '../../../services/usable_built_ins';
import { platformPluginModules } from '../../../services/translation_graph/adapters/builtin_modules';
import { offeredPlugins, type OfferedPlugin } from '../../../services/translation_graph/adapters/remote/by_address';
import { RemoteAdapterManifestFile } from '../../../services/translation_graph/adapters/remote/manifest';
import { teamPluginSpecsOf } from '../../../services/translation_graph/adapters/remote/plugin_specs_check';
import { listRemoteAdapters, type RemoteAdapterRow } from '../../../services/translation_graph/adapters/remote/store';
import { teamPluginSet, type SkippedPackage } from '../../../services/translation_graph/adapters/remote/team_plugins';
import { pluginImportLine } from '../../../services/translation_graph/movement/plugin_text';
import { platformPluginSpecs } from '../../../services/translation_graph/movement/plugin_specs';
import { EXEMPT, decidesEach } from '../../access_route';
import { actingPrincipal, isTeamAdmin, userProcedure as sharedUserProcedure } from '../procedures';
import { trpc } from '../trpc';

export interface PluginPackageItem {
  package: string;
  description: string | null;
  origin: 'bundled' | 'team';
  /** The module that serves a team's package; null for a bundled one. */
  slug: string | null;
  pluginCount: number;
  /** The names a program imports the package's plugins by. */
  pluginNames: string[];
  state: 'ready' | 'unreadable';
  /** Which problem left a team package unused; null when it is ready. */
  kind: SkippedPackage['kind'] | null;
  /** Why a team package is unreadable. */
  reason: string | null;
}

export interface PluginPackageDetail extends PluginPackageItem {
  importLine: string;
  plugins: OfferedPlugin[];
  team: {
    slug: string;
    baseUrl: string;
    fetchedAt: string | null;
    /** When the team installed the module; null for a module whose install row is gone. */
    addedOn: string | null;
  } | null;
}

/** A package as the pages read it: its item, its specs (for the detail), and where a team's is served. */
interface ListedPackage {
  item: PluginPackageItem;
  specs: Record<string, PluginSpec>;
  team: PluginPackageDetail['team'];
}

const programNames = (specs: Record<string, PluginSpec>) => Object.entries(specs).map(([key, spec]) => pluginName(pluginProgramNameOf(key, spec)));

function bundledPackages(): ListedPackage[] {
  const byPackage = new Map<string, Record<string, PluginSpec>>();
  for (const [key, spec] of Object.entries(platformPluginSpecs({ modules: platformPluginModules() }))) {
    if (!bundledPluginUsable(key) || spec.package === undefined) continue;
    byPackage.set(spec.package, { ...byPackage.get(spec.package), [key]: spec });
  }
  return [...byPackage].map(([tag, specs]) => ({
    item: { package: tag, description: null, origin: 'bundled', slug: null, pluginCount: Object.keys(specs).length, pluginNames: programNames(specs), state: 'ready', kind: null, reason: null },
    specs,
    team: null,
  }));
}

const fetchedAtOf = (row: RemoteAdapterRow | undefined) => row?.manifest_fetched_at?.toISOString() ?? null;

const addedOnOf = (row: RemoteAdapterRow | undefined) => row?.created_at.toISOString() ?? null;

async function teamPackages(teamId: TeamId): Promise<ListedPackage[]> {
  const [set, rows] = await Promise.all([teamPluginSet(teamId), listRemoteAdapters({ teamId })]);
  const ready = set.packages.map(
    (held): ListedPackage => ({
      item: {
        package: held.package,
        description: held.description,
        origin: 'team',
        slug: held.slug,
        pluginCount: Object.keys(held.specs).length,
        pluginNames: programNames(held.specs),
        state: 'ready',
        kind: null,
        reason: null,
      },
      specs: held.specs,
      team: { slug: held.slug, baseUrl: held.baseUrl, fetchedAt: held.fetchedAt?.toISOString() ?? null, addedOn: addedOnOf(rows.find((row) => row.adapter_type === held.slug)) },
    }),
  );
  const unreadable = set.skipped.flatMap((skipped): ListedPackage[] => {
    const row = rows.find((candidate) => candidate.adapter_type === skipped.slug);
    const parsed = RemoteAdapterManifestFile.safeParse(row?.manifest);
    if (!parsed.success || parsed.data.plugins === undefined) return [];
    const specs = teamPluginSpecsOf(parsed.data.plugins);
    return [
      {
        item: {
          package: skipped.package,
          description: parsed.data.description ?? null,
          origin: 'team',
          slug: skipped.slug,
          pluginCount: Object.keys(specs).length,
          pluginNames: programNames(specs),
          state: 'unreadable',
          kind: skipped.kind,
          reason: skipped.reason,
        },
        specs,
        team: { slug: skipped.slug, baseUrl: parsed.data.baseUrl, fetchedAt: fetchedAtOf(row), addedOn: addedOnOf(row) },
      },
    ];
  });
  return [...ready, ...unreadable];
}

const pluginsRouter = (procedure: typeof trpc.procedure) => {
  const userProcedure = sharedUserProcedure(procedure);
  const teamOfCall = () => currentContext().user.teamId as TeamId;
  const packagesFor = async (teamId: TeamId) => [...bundledPackages(), ...(await teamPackages(teamId))];

  return trpc.router({
    list: userProcedure.query(async (): Promise<{ packages: PluginPackageItem[]; mayManage: boolean }> => {
      const listed = await packagesFor(teamOfCall());
      return {
        packages: listed.map(({ item }) => item).sort((a, b) => a.package.localeCompare(b.package)),
        mayManage: await isTeamAdmin(actingPrincipal()),
      };
    }),

    /**
     * One package, or null when there is none by that name or this deployment could not use it.
     * A team module is addressed by its slug, because a module skipped as a twin of another (or
     * as claiming a bundled package) is listed under the package it was blocked by.
     */
    get: userProcedure.input(z.object({ package: z.string(), slug: z.string().optional() })).query(async ({ input }): Promise<PluginPackageDetail | null> => {
      const listed = (await packagesFor(teamOfCall())).find(
        ({ item }) => item.package === input.package && (input.slug === undefined || item.slug === input.slug),
      );
      if (listed === undefined) return null;
      return {
        ...listed.item,
        importLine: pluginImportLine(listed.item.package),
        plugins: offeredPlugins(listed.item.package, listed.specs),
        team: listed.team,
      };
    }),
  });
};

decidesEach('plugins', {
  list: EXEMPT.teamCatalog,
  get: EXEMPT.teamCatalog,
});

export { pluginsRouter };
