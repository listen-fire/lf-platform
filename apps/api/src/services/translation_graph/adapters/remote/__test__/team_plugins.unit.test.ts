// A team's plugins, read off its stored modules. The rows are built from the
// fake words server's own manifest, stored as an install stores it.

import type { TeamId } from '../../../../../generated/kysely/core/Team';

import { FAKE_PLUGIN_TOKEN, startFakePluginServer, type FakePluginServer } from '../../../../../scripts/dev/fake_plugin_server';

const mockRows = jest.fn();
jest.mock('../store', () => ({
  ...jest.requireActual('../store'),
  listRemoteAdapters: (...args: unknown[]) => mockRows(...args),
}));

// A package named in `throwingPackages` has its spec check throw, as a wasm trap would.
const throwingPackages = new Set<string>();
jest.mock('../plugin_specs_check', () => {
  const actual = jest.requireActual('../plugin_specs_check');
  return {
    ...actual,
    pluginSpecsRefusal: (specs: Record<string, { package?: string }>) => {
      const tag = Object.values(specs)[0]?.package;
      if (tag !== undefined && throwingPackages.has(tag)) throw new Error('wasm trap');
      return actual.pluginSpecsRefusal(specs);
    },
  };
});

import { teamAdapterManifestSet } from '../../team_manifests';
import { installableManifest } from '../by_address';
import { RemoteAdapterManifestFile } from '../manifest';
import { readModuleManifest } from '../read_server';
import type { RemoteAdapterRow } from '../store';
import { forgetTeamPlugins, teamPluginSet, teamPluginSetOf } from '../team_plugins';

const TEAM = 'team-1' as TeamId;

let server: FakePluginServer;
let wordsRow: RemoteAdapterRow;
let otherRow: RemoteAdapterRow;

function rowOf(manifest: RemoteAdapterManifestFile): RemoteAdapterRow {
  return {
    id: `row-${manifest.adapterType}` as RemoteAdapterRow['id'],
    team_id: TEAM,
    adapter_type: manifest.adapterType,
    base_url: manifest.baseUrl,
    auth_strategy: manifest.authStrategy,
    credentials_id: null,
    manifest,
    created_at: new Date(0),
    updated_at: new Date(0),
    manifest_fetched_at: new Date(0),
  };
}

function manifestOf(row: RemoteAdapterRow): RemoteAdapterManifestFile {
  return RemoteAdapterManifestFile.parse(row.manifest);
}

/** The row with its first plugin's spec merged with `change`, as stored since. */
function withSpec(row: RemoteAdapterRow, change: Record<string, unknown>): RemoteAdapterRow {
  const manifest = manifestOf(row);
  if (manifest.plugins === undefined) throw new Error('the row declares plugins');
  const [first, ...rest] = manifest.plugins.plugins;
  if (first === undefined) throw new Error('the row declares a plugin');
  const plugins = { ...manifest.plugins, plugins: [{ ...first, spec: { ...first.spec, ...change } }, ...rest] };
  return { ...row, manifest: { ...manifest, plugins }, updated_at: new Date(1) };
}

/** The row with its first plugin renamed (as a hand-typed or earlier row can be). */
function withFirstPluginNamed(row: RemoteAdapterRow, name: string): RemoteAdapterRow {
  const manifest = manifestOf(row);
  if (manifest.plugins === undefined) throw new Error('the row declares plugins');
  const [first, ...rest] = manifest.plugins.plugins;
  if (first === undefined) throw new Error('the row declares a plugin');
  return { ...row, manifest: { ...manifest, plugins: { ...manifest.plugins, plugins: [{ ...first, name }, ...rest] } } };
}

beforeAll(async () => {
  server = await startFakePluginServer();
  const read = await readModuleManifest({ baseUrl: server.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN }, { teamId: TEAM });
  if (!read.ok) throw new Error(read.failure.message);
  const words = RemoteAdapterManifestFile.parse(installableManifest(read.manifest, { baseUrl: server.baseUrl, authStrategy: { kind: 'bearer' } }));
  wordsRow = rowOf(words);
  if (words.plugins === undefined) throw new Error('the words server declares plugins');
  // Its plugins answer to names of their own: a name another module serves is refused.
  const renamed = words.plugins.plugins.map((plugin) => ({ ...plugin, name: plugin.name === 'initials' ? 'letters' : 'is-tiny' }));
  otherRow = rowOf({ ...words, adapterType: 'other', plugins: { ...words.plugins, package: '@acme/other', plugins: renamed } });
});

afterAll(() => server.close());

beforeEach(() => {
  throwingPackages.clear();
  mockRows.mockReset();
  forgetTeamPlugins(TEAM);
});

describe('teamPluginSetOf', () => {
  it('keys each plugin by package and program name, owned by its install', () => {
    const set = teamPluginSetOf([wordsRow]);
    expect(Object.keys(set.specs)).toEqual(expect.arrayContaining(['@acme/words/initials', '@acme/words/is_short']));
    expect(set.owners.get('@acme/words/is_short')).toEqual({ slug: 'words', wireName: 'is-short', pure: true, baseUrl: server.baseUrl });
    expect(set.owners.get('@acme/words/initials')).toEqual({ slug: 'words', wireName: 'initials', pure: false, baseUrl: server.baseUrl });
    expect(set.packages).toEqual([
      expect.objectContaining({ slug: 'words', package: '@acme/words', baseUrl: server.baseUrl, fetchedAt: new Date(0) }),
    ]);
  });

  it('skips a stored spec this release cannot read, with a reason, and keeps the rest', () => {
    const set = teamPluginSetOf([wordsRow, withSpec(otherRow, { argTypes: { name: { kind: 'noSuchKind' } } })]);
    expect(set.skipped).toEqual([expect.objectContaining({ slug: 'other', package: '@acme/other', kind: 'specs-refused', reason: expect.any(String) })]);
    expect(set.specs['@acme/words/initials']).toBeDefined();
    expect(set.specs['@acme/other/letters']).toBeUndefined();
  });

  it('skips a package whose check throws, with a note, and keeps the rest', async () => {
    throwingPackages.add('@acme/other');
    const rows = [wordsRow, { ...otherRow, id: 'row-throws' as RemoteAdapterRow['id'] }];
    const set = teamPluginSetOf(rows);
    expect(set.skipped).toEqual([
      expect.objectContaining({ slug: 'other', package: '@acme/other', kind: 'specs-refused', reason: 'the check failed (wasm trap)' }),
    ]);
    expect(set.specs['@acme/words/initials']).toBeDefined();
    mockRows.mockResolvedValue(rows);
    expect((await teamPluginSet(TEAM)).specs['@acme/words/initials']).toBeDefined();
  });

  it("skips a package whose plugin has a name the platform's plugins serve, and keeps the rest", () => {
    const set = teamPluginSetOf([wordsRow, withFirstPluginNamed(otherRow, 'fetch_url')]);
    expect(set.skipped).toEqual([
      {
        slug: 'other',
        package: '@acme/other',
        kind: 'name-taken',
        reason: `its plugin "fetch_url" is already served by Listen-Fire's own plugins; rename it on the server`,
      },
    ]);
    expect(set.specs['@acme/other/fetch_url']).toBeUndefined();
    expect(set.specs['@acme/words/initials']).toBeDefined();
  });

  it('skips a package whose plugin has a name an earlier module serves', () => {
    const clash = withFirstPluginNamed(otherRow, 'initials');
    const set = teamPluginSetOf([wordsRow, clash]);
    expect(set.skipped).toEqual([expect.objectContaining({ slug: 'other', kind: 'name-taken', reason: expect.stringContaining('your module "words"') })]);
  });

  it('skips a package an earlier module already serves', () => {
    const set = teamPluginSetOf([wordsRow, rowOf({ ...manifestOf(wordsRow), adapterType: 'words_again' })]);
    expect(set.skipped).toEqual([expect.objectContaining({ slug: 'words_again', package: '@acme/words', kind: 'package-held' })]);
    expect(set.owners.get('@acme/words/initials')?.slug).toBe('words');
  });

  it("skips a package under Listen-Fire's own tags, stored past the install's check", () => {
    const words = manifestOf(wordsRow);
    if (words.plugins === undefined) throw new Error('the words row declares plugins');
    const set = teamPluginSetOf([rowOf({ ...words, plugins: { ...words.plugins, package: '@lf/web' } })]);
    expect(set.skipped).toEqual([expect.objectContaining({ package: '@lf/web', kind: 'package-reserved' })]);
    expect(set.owners.size).toBe(0);
  });

  it('an override of null drops the module', () => {
    expect(teamPluginSetOf([wordsRow], { override: { slug: 'words', manifest: null } }).specs).toEqual({});
  });

  it('an override stands in for the stored manifest, or adds a module not stored', () => {
    const replaced = teamPluginSetOf([wordsRow], { override: { slug: 'words', manifest: manifestOf(otherRow) } });
    expect(Object.keys(replaced.specs)).toEqual(expect.arrayContaining(['@acme/other/letters']));
    expect(replaced.specs['@acme/words/initials']).toBeUndefined();

    const added = teamPluginSetOf([wordsRow], { override: { slug: 'other', manifest: manifestOf(otherRow) } });
    expect(added.packages.map((held) => held.package)).toEqual(['@acme/words', '@acme/other']);
  });
});

describe('teamPluginSet', () => {
  it('reads the team once until told to forget', async () => {
    mockRows.mockResolvedValue([wordsRow]);
    await teamPluginSet(TEAM);
    await teamPluginSet(TEAM);
    expect(mockRows).toHaveBeenCalledTimes(1);
    forgetTeamPlugins(TEAM);
    await teamPluginSet(TEAM);
    expect(mockRows).toHaveBeenCalledTimes(2);
  });

  it('reads again for an override, and keeps nothing of it', async () => {
    mockRows.mockResolvedValue([wordsRow]);
    expect((await teamPluginSet(TEAM, { override: { slug: 'words', manifest: null } })).specs).toEqual({});
    expect((await teamPluginSet(TEAM)).specs['@acme/words/initials']).toBeDefined();
  });
});

describe('the adapter catalog', () => {
  it('a plugin module is not an adapter', async () => {
    mockRows.mockResolvedValue([wordsRow]);
    const set = await teamAdapterManifestSet(TEAM, { notes: [] });
    expect(set.manifests.map((manifest) => manifest.adapterType)).not.toContain('words');
    expect(set.remoteSlugs.has('words')).toBe(false);
    expect(set.remoteDegraded).toBe(false);
  });

  it('reads a module as its override says', async () => {
    mockRows.mockResolvedValue([]);
    const adapter = { ...manifestOf(wordsRow), adapterType: 'acme_crm', kind: 'adapter' as const };
    const set = await teamAdapterManifestSet(TEAM, { notes: [], override: { slug: 'acme_crm', manifest: adapter } });
    expect(set.remoteSlugs.has('acme_crm')).toBe(true);
  });
});
