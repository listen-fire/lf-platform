// A plugin's call as a page shows it is a call the checker binds: a package
// import binds each member by the language's own plugin name (`is-short` is
// `words.isShort`), never by its registry spelling. The specs are the fake
// words server's own, read over the wire as an install reads them.

import { EMPTY_CATALOG_SNAPSHOT, LANGUAGE_VERSION, checkSourceInRust, diagnosticSeverity, type PluginSpec } from 'movement-lang';

import { FAKE_PLUGIN_TOKEN, FAKE_WORDS_PACKAGE, startFakePluginServer, type FakePluginServer } from '../../../../../scripts/dev/fake_plugin_server';
import { pluginImportLine } from '../../../movement/plugin_text';
import { offeredPlugins } from '../by_address';
import { teamPluginSpecsOf } from '../plugin_specs_check';
import { readModuleManifest } from '../read_server';

let server: FakePluginServer;
let specs: Record<string, PluginSpec>;

beforeAll(async () => {
  server = await startFakePluginServer();
  const read = await readModuleManifest({ baseUrl: server.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN }, { teamId: 'team-1' });
  if (!read.ok) throw new Error(read.failure.message);
  specs = teamPluginSpecsOf(read.manifest.plugins);
});

afterAll(async () => {
  await server.close();
});

/** The error codes the checker reports for a program that makes `call` with one text argument. */
function errorsOfCall(call: string): string[] {
  const source = `${pluginImportLine(FAKE_WORDS_PACKAGE)}
function probe() {
  return ${call}("Vireo Robotics")
}
`;
  return checkSourceInRust(source, { ...EMPTY_CATALOG_SNAPSHOT, plugins: specs }, { languageVersion: LANGUAGE_VERSION })
    .filter((diagnostic) => diagnosticSeverity(diagnostic) === 'error')
    .map((diagnostic) => diagnostic.code);
}

describe('offeredPlugins', () => {
  it('spells each call with its arguments', () => {
    expect(offeredPlugins(FAKE_WORDS_PACKAGE, specs).map((plugin) => plugin.signature)).toEqual(['words.initials(name)', 'words.isShort(text)']);
  });

  it('shows each call in the language plugin name, a dashed name in camel case', () => {
    expect(offeredPlugins(FAKE_WORDS_PACKAGE, specs).map((plugin) => plugin.call)).toEqual(['words.initials', 'words.isShort']);
  });

  it('shows only calls the checker binds', () => {
    for (const plugin of offeredPlugins(FAKE_WORDS_PACKAGE, specs)) expect(errorsOfCall(plugin.call)).toEqual([]);
  });

  it('would mislead in the registry spelling, which the checker does not bind', () => {
    expect(errorsOfCall('words.is_short')).toEqual(['MOV_V5_UNKNOWN_MEMBER']);
  });
});
