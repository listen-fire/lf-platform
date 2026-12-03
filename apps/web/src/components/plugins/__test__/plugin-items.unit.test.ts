import { addressOf, packageOfSegments, pluginHref, pluginMatches, sameItem, sortedPlugins, type PluginListItem } from '../plugin-items';

function item(overrides: Partial<PluginListItem>): PluginListItem {
  return {
    package: '@lf/web',
    description: null,
    origin: 'bundled',
    slug: null,
    pluginCount: 1,
    pluginNames: ['fetch_url', 'research'],
    state: 'ready',
    reason: null,
    ...overrides,
  };
}

const webItem = item({});
const team = item({ package: '@acme/words', origin: 'team', slug: 'words', description: 'Word tools', pluginNames: ['initials'] });
const twin = item({ package: '@acme/words', origin: 'team', slug: 'words2', state: 'unreadable', reason: 'a twin' });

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
    expect(sameItem(twin, addressOf(team))).toBe(false);
    expect(sameItem(twin, addressOf(twin))).toBe(true);
  });
  it('sorts by package then module', () => expect(sortedPlugins([webItem, twin, team]).map((i) => i.slug)).toEqual(['words', 'words2', null]));
});
