// What a read manifest may be installed as, held to each rule in turn. The
// manifest is the fake words server's own answer, so a rule is tested against
// what a real module sends.

import type { WireManifestResultShape } from 'engine-contracts';

import { FAKE_PLUGIN_TOKEN, startFakePluginServer, type FakePluginServer } from '../../../../../scripts/dev/fake_plugin_server';
import { moduleKindOf, moduleProblems } from '../module_checks';
import { readModuleManifest } from '../read_server';

let server: FakePluginServer;
let words: WireManifestResultShape;

beforeAll(async () => {
  server = await startFakePluginServer();
  const read = await readModuleManifest({ baseUrl: server.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN }, { teamId: 'team-1' });
  if (!read.ok) throw new Error(read.failure.message);
  words = read.manifest;
});

afterAll(() => server.close());

const kinds = (problems: ReturnType<typeof moduleProblems>) => problems.map((problem) => problem.kind);

function withPackage(manifest: WireManifestResultShape, tag: string): WireManifestResultShape {
  if (manifest.plugins === undefined) throw new Error('the words manifest declares plugins');
  return { ...manifest, plugins: { ...manifest.plugins, package: tag } };
}

/** The first plugin's spec, with `change` merged in. */
function withSpec(manifest: WireManifestResultShape, change: Record<string, unknown>): WireManifestResultShape {
  if (manifest.plugins === undefined) throw new Error('the words manifest declares plugins');
  const [first, ...rest] = manifest.plugins.plugins;
  if (first === undefined) throw new Error('the words manifest declares a plugin');
  return { ...manifest, plugins: { ...manifest.plugins, plugins: [{ ...first, spec: { ...first.spec, ...change } }, ...rest] } };
}

describe('moduleKindOf', () => {
  it('is the kind a module states', () => {
    expect(moduleKindOf({ kind: 'core', plugins: undefined })).toBe('core');
    expect(moduleKindOf({ kind: 'adapter', plugins: words.plugins })).toBe('adapter');
  });

  it('is a plugin when none is stated and plugins are declared, else an adapter', () => {
    expect(moduleKindOf({ plugins: words.plugins })).toBe('plugin');
    expect(moduleKindOf({})).toBe('adapter');
  });
});

describe('moduleProblems', () => {
  it('accepts the words module', () => {
    expect(moduleProblems(words, { held: [] })).toEqual([]);
  });

  it('refuses a built-in slug', () => {
    expect(kinds(moduleProblems({ ...words, adapterType: 'slack' }, { held: [] }))).toContain('slug-built-in');
  });

  it('refuses a slug the team holds', () => {
    const problems = moduleProblems(words, { held: [{ slug: 'words', packageTag: null, pluginNames: [] }] });
    expect(problems).toContainEqual({ kind: 'slug-installed', message: 'Your team already has a module called "words". Refresh it from its page instead.' });
  });

  it.each(['@lf/words', '@LF/words', '@lf-platform/words', '@Lf-Platform/words'])('refuses the reserved tag %s', (tag) => {
    expect(kinds(moduleProblems(withPackage(words, tag), { held: [] }))).toContain('package-reserved');
  });

  it('accepts a tag that only begins like a reserved one', () => {
    expect(kinds(moduleProblems(withPackage(words, '@lfx/words'), { held: [] }))).not.toContain('package-reserved');
  });

  it('refuses a tag another install holds', () => {
    const problems = moduleProblems(words, { held: [{ slug: 'other', packageTag: '@acme/words', pluginNames: [] }] });
    expect(problems).toContainEqual({ kind: 'package-taken', message: 'Your module "other" already serves plugins under "@acme/words".' });
  });

  it('compares held tags exactly', () => {
    expect(kinds(moduleProblems(words, { held: [{ slug: 'other', packageTag: '@ACME/words', pluginNames: [] }] }))).not.toContain('package-taken');
  });

  it('refuses a spec the checker cannot read', () => {
    const problems = moduleProblems(withSpec(words, { argTypes: { name: { kind: 'noSuchKind' } } }), { held: [] });
    expect(problems).toContainEqual({ kind: 'spec-refused', message: expect.stringMatching(/^This release can't read the plugin specs: .+/) });
  });

  it('refuses plugins that need a sign in', () => {
    const credentials = [{ kind: 'static', name: 'words_key', fields: [{ name: 'key', secret: true }] }];
    const problems = moduleProblems(JSON.parse(JSON.stringify({ ...words, credentials })), { held: [] });
    expect(problems).toContainEqual({ kind: 'plugins-need-sign-in', message: "This server's plugins need a person's sign-in, which plugins don't support yet." });
  });

  it('refuses a core module', () => {
    expect(kinds(moduleProblems({ ...words, kind: 'core', slot: 'models' }, { held: [] }))).toContain('core-module');
  });

  describe('a plugin name another plugin already answers to', () => {
    /** The first plugin renamed, as a server's author would spell it. */
    function withFirstPluginNamed(manifest: WireManifestResultShape, name: string): WireManifestResultShape {
      if (manifest.plugins === undefined) throw new Error('the words manifest declares plugins');
      const [first, ...rest] = manifest.plugins.plugins;
      if (first === undefined) throw new Error('the words manifest declares a plugin');
      return { ...manifest, plugins: { ...manifest.plugins, plugins: [{ ...first, name }, ...rest] } };
    }

    it("refuses a name the platform's plugins serve, naming it and who serves it", () => {
      const problems = moduleProblems(withFirstPluginNamed(words, 'fetch_url'), { held: [] });
      expect(problems).toEqual([
        {
          kind: 'plugin-name-taken',
          message: `The plugin "fetch_url" is already served by Listen-Fire's own plugins, and a program may import a plugin by its name alone. Rename it on the server.`,
        },
      ]);
    });

    it('refuses a name another install serves, in either spelling', () => {
      const held = [{ slug: 'other', packageTag: '@acme/other', pluginNames: ['is_short'] }];
      const problems = moduleProblems(words, { held });
      expect(problems.map((problem) => problem.kind)).toEqual(['plugin-name-taken']);
      expect(problems[0]?.message).toContain('your module "other"');
    });

    it('does not hold the refreshed module against itself', () => {
      const held = [{ slug: 'words', packageTag: '@acme/words', pluginNames: ['initials', 'is_short'] }];
      expect(moduleProblems(words, { held, refreshing: 'words' })).toEqual([]);
    });
  });

  describe('on refresh', () => {
    it('refuses a slug that changed', () => {
      const problems = moduleProblems({ ...words, adapterType: 'letters' }, { held: [], refreshing: 'words' });
      expect(problems).toContainEqual({ kind: 'slug-changed', message: 'The server now calls itself "letters", not "words". Add it as a new module, then remove the old one.' });
    });

    it('does not hold the module against itself', () => {
      const held = [{ slug: 'words', packageTag: '@acme/words', pluginNames: [] }];
      expect(moduleProblems(words, { held, refreshing: 'words' })).toEqual([]);
    });
  });
});
