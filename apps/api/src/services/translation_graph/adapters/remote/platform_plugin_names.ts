// The program names the platform's own plugins answer to. A program may import
// a plugin by its bare name when one package serves it, so a team's plugin
// that shares a name with one of these would make the bare import ambiguous
// for every program of the team.

import { bundledPluginSpecs, pluginProgramName } from 'movement-engine/public/plugins';

import { platformPluginModules } from '../builtin_modules';

/** Every program name a bundled plugin or a platform plugin module serves. */
export function platformPluginProgramNames(): Set<string> {
  const names = new Set<string>();
  for (const key of Object.keys(bundledPluginSpecs())) names.add(key.slice(key.lastIndexOf('/') + 1));
  for (const definition of platformPluginModules()) {
    for (const plugin of definition.plugins) names.add(pluginProgramName(plugin.signature.name));
  }
  return names;
}
