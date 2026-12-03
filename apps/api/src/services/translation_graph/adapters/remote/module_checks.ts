// What a module server may be installed as: the rules a read manifest is held
// to before anything of it is stored, on first install and again on every
// refresh. Each is a problem the person is told by name, so a refusal says
// what to change.

import type { WireManifestResultShape } from 'engine-contracts';
import { neverAsAny } from 'movement-lang';

import { pluginProgramName } from 'movement-engine/public/plugins';

import { platformPluginProgramNames } from './platform_plugin_names';
import { pluginSpecsRefusal, teamPluginSpecsOf } from './plugin_specs_check';
import { remoteSlugRefusal } from './slugs';

export type ModuleKind = 'adapter' | 'plugin' | 'core';

/** A module's kind: the one it states, else a plugin when it declares
 *  plugins (a server that serves only plugins states none), else an adapter. */
export function moduleKindOf(manifest: Pick<WireManifestResultShape, 'kind' | 'plugins'>): ModuleKind {
  return manifest.kind ?? (manifest.plugins !== undefined ? 'plugin' : 'adapter');
}

export type ModuleProblem = {
  kind: 'slug-built-in' | 'slug-installed' | 'slug-changed' | 'package-reserved' | 'package-taken' | 'plugin-name-taken' | 'spec-refused' | 'plugins-need-sign-in' | 'core-module' | 'connection-name-taken';
  message: string;
};

/** A module the team already holds, by what it is found by. */
export interface HeldModule {
  slug: string;
  packageTag: string | null;
  /** The program names its plugins answer to. */
  pluginNames: readonly string[];
}

/** Package tags only Listen-Fire's own plugins may use, compared without case. */
const RESERVED_PACKAGE_PREFIXES = ['@lf/', '@lf-platform/'] as const;

export function isReservedPackage(tag: string): boolean {
  return RESERVED_PACKAGE_PREFIXES.some((prefix) => tag.toLowerCase().startsWith(prefix));
}

/** What stops `manifest` being installed (or, with `refreshing`, being the
 *  module's new manifest), empty when nothing does. `refreshing` is the slug
 *  of the module being refreshed: it is not held against itself, and the
 *  server must still call itself that. */
export function moduleProblems(
  manifest: WireManifestResultShape,
  context: { held: readonly HeldModule[]; refreshing?: string },
): ModuleProblem[] {
  const problems: ModuleProblem[] = [];
  const slug = manifest.adapterType;
  const others = context.held.filter((module) => module.slug !== context.refreshing);

  if (context.refreshing !== undefined && slug !== context.refreshing) {
    problems.push({
      kind: 'slug-changed',
      message: `The server now calls itself "${slug}", not "${context.refreshing}". Add it as a new module, then remove the old one.`,
    });
  } else {
    const builtIn = remoteSlugRefusal(slug);
    if (builtIn !== null) problems.push({ kind: 'slug-built-in', message: `${builtIn}.` });
    else if (others.some((module) => module.slug === slug)) {
      problems.push({
        kind: 'slug-installed',
        message: `Your team already has a module called "${slug}". Refresh it from its page instead.`,
      });
    }
  }

  const tag = manifest.plugins?.package;
  if (tag !== undefined) {
    if (isReservedPackage(tag)) {
      problems.push({
        kind: 'package-reserved',
        message: `"${tag}" starts with @lf/ or @lf-platform/, which only Listen-Fire's own plugins may use.`,
      });
    }
    const holder = others.find((module) => module.packageTag === tag);
    if (holder !== undefined) {
      problems.push({ kind: 'package-taken', message: `Your module "${holder.slug}" already serves plugins under "${tag}".` });
    }
    const taken = new Map<string, string>();
    for (const name of platformPluginProgramNames()) taken.set(name, "Listen-Fire's own plugins");
    for (const module of others) for (const name of module.pluginNames) if (!taken.has(name)) taken.set(name, `your module "${module.slug}"`);
    for (const plugin of manifest.plugins?.plugins ?? []) {
      const holder = taken.get(pluginProgramName(plugin.name));
      if (holder !== undefined) {
        problems.push({
          kind: 'plugin-name-taken',
          message: `The plugin "${plugin.name}" is already served by ${holder}, and a program may import a plugin by its name alone. Rename it on the server.`,
        });
      }
    }
    const refusal = pluginSpecsRefusal(teamPluginSpecsOf(manifest.plugins));
    if (refusal !== undefined) problems.push({ kind: 'spec-refused', message: `This release can't read the plugin specs: ${refusal}` });
    if ((manifest.credentials ?? []).length > 0) {
      problems.push({
        kind: 'plugins-need-sign-in',
        message: "This server's plugins need a person's sign-in, which plugins don't support yet.",
      });
    }
  }

  const kind = moduleKindOf(manifest);
  switch (kind) {
    case 'core':
      problems.push({
        kind: 'core-module',
        message: "This is a core module, which fills a part of the deployment itself. Teams can't add one.",
      });
      break;
    case 'adapter':
    case 'plugin':
      break;
    default:
      return neverAsAny(kind);
  }
  return problems;
}
