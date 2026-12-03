import { addressOf, packageOfSegments, pluginHref, chosenItem, pluginMatches, skipNoteOf, sortedPlugins, type PluginListItem } from '../plugin-items';

function item(overrides: Partial<PluginListItem>): PluginListItem {
  return {
    package: '@lf/web',
    description: null,
    origin: 'bundled',
    slug: null,
    pluginCount: 1,
    pluginNames: ['fetch_url', 'research'],
    state: 'ready',
    kind: null,
    reason: null,
    ...overrides,
  };
}

const webItem = item({});
const team = item({ package: '@acme/words', origin: 'team', slug: 'words', description: 'Word tools', pluginNames: ['initials'] });
const twin = item({ package: '@acme/words', origin: 'team', slug: 'words2', state: 'unreadable', kind: 'package-held', reason: 'your module "words" already serves it' });

describe('addresses', () => {
  it('round trips a package through its address', () => expect(packageOfSegments(['%40acme', 'words'])).toBe('@acme/words'));
  it('builds the address', () => expect(pluginHref('@acme/words')).toBe('/plugins/%40acme/words'));
  it('adds the module for a team item', () => expect(pluginHref('@acme/words', 'words2')).toBe('/plugins/%40acme/words?module=words2'));
  it('keeps a malformed segment as written', () => expect(packageOfSegments(['%E0%A4'])).toBe('%E0%A4'));
});

describe('pluginMatches', () => {
  it('matches a package by a plugin it serves', () => expect(pluginMatches(webItem, 'research')).toBe(true));
  it('matches the package and description', () => {
    expect(pluginMatches(team, 'acme')).toBe(true);
    expect(pluginMatches(team, 'TOOLS')).toBe(true);
    expect(pluginMatches(team, 'zzz')).toBe(false);
  });
  it('matches everything on an empty query', () => expect(pluginMatches(webItem, ' ')).toBe(true));
});

describe('identity', () => {
  it('tells twins of one package apart by module', () => {
    expect(chosenItem([twin, team], addressOf(team))).toBe(team);
    expect(chosenItem([team, twin], addressOf(twin))).toBe(twin);
  });
  it('chooses only the working module for a bare package address', () => {
    expect(chosenItem([twin, team], { package: '@acme/words', slug: null })).toBe(team);
  });
  it('chooses nothing for an unknown address', () => expect(chosenItem([team], { package: '@acme/nope', slug: null })).toBeNull());
  it('sorts by package then module', () => expect(sortedPlugins([webItem, twin, team]).map((i) => i.slug)).toEqual(['words', 'words2', null]));
});

describe('skipNoteOf', () => {
  it('says nothing for a ready package', () => expect(skipNoteOf(team)).toBeNull());
  it('names a plugin name another plugin already uses, and says to rename it', () => {
    const note = skipNoteOf({ kind: 'name-taken', reason: 'its plugin "x" is already served by words; rename it on the server' });
    expect(note?.label).toBe('Not in use');
    expect(note?.text).toContain('already used by another plugin on your team');
    expect(note?.text).toContain('Rename it on the server, then refresh it.');
    expect(note?.text).not.toContain("can't read");
  });
  it('says another module already serves a held package', () => {
    const note = skipNoteOf({ kind: 'package-held', reason: 'your module "words" already serves it' });
    expect(note?.label).toBe('Not in use');
    expect(note?.text).toContain('Another installed module already serves this package');
    expect(note?.text).not.toContain('Refresh');
  });
  it('says a reserved package belongs to Listen-Fire', () => {
    const note = skipNoteOf({ kind: 'package-reserved', reason: "only Listen-Fire's own plugins may use it" });
    expect(note?.label).toBe('Not in use');
    expect(note?.text).toContain('@lf/ or @lf-platform/ belong to Listen-Fire');
    expect(note?.text).toContain('Rename the package on the server');
  });
  it('keeps the cannot-read note for refused specs, without doubling a full stop', () => {
    const note = skipNoteOf({ kind: 'specs-refused', reason: 'bad type.' });
    expect(note?.label).toBe("Can't be read");
    expect(note?.text).toBe("This release can't read this module's plugin specs (bad type). Refresh it from its server.");
  });
});
