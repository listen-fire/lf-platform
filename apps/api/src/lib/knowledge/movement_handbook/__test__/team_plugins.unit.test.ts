// A team's plugin packages in its automations handbook: one chapter each,
// spelled as a program writes the import and the calls. The package is the
// fake words server's own declaration, read over its wire.

import type { TeamPluginPackage } from '../../../../services/translation_graph/adapters/remote/team_plugins';

import { FAKE_PLUGIN_TOKEN, startFakePluginServer, type FakePluginServer } from '../../../../scripts/dev/fake_plugin_server';
import { teamPluginSpecsOf } from '../../../../services/translation_graph/adapters/remote/plugin_specs_check';
import { readModuleManifest } from '../../../../services/translation_graph/adapters/remote/read_server';
import { getLibraryShelf, readBook } from '../../library';
import { getMovementHandbook } from '../index';

let server: FakePluginServer;
let wordsPackage: TeamPluginPackage;

beforeAll(async () => {
  server = await startFakePluginServer();
  const read = await readModuleManifest({ baseUrl: server.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN }, { teamId: 'team-1' });
  if (!read.ok) throw new Error(read.failure.message);
  wordsPackage = {
    slug: 'words',
    package: '@acme/words',
    description: null,
    baseUrl: server.baseUrl,
    fetchedAt: new Date(0),
    specs: teamPluginSpecsOf(read.manifest.plugins),
  };
});

afterAll(() => server.close());

describe("a team's plugins in the handbook", () => {
  it('adds a chapter per team package', () => {
    const book = getMovementHandbook({ teamPlugins: [wordsPackage] });
    const chapter = book.chapters['plugin:@acme/words'];
    expect(chapter?.title).toBe("@acme/words (your team's plugins)");
    expect(chapter?.content).toContain('import { `@acme/words` as words } from plugins');
    expect(chapter?.content).toContain('words.initials(name: text)');
    expect(chapter?.content).toContain('words.isShort(text: text)');
    expect(chapter?.content).not.toContain('is_short');
    expect(chapter?.content).toContain('Answers `boolean`.');
    expect(chapter?.content).toContain('The initials of a name');
    expect(chapter?.content).toContain('Not priced.');
  });

  it('has no team chapter without team plugins', () => {
    expect(getMovementHandbook().chapters['plugin:@acme/words']).toBeUndefined();
  });

  it('reaches the shelf and the reader', () => {
    const shelf = getLibraryShelf(undefined, { teamPlugins: [wordsPackage] });
    expect(shelf.find((book) => book.bookId === 'automations')?.chapters.map((chapter) => chapter.id)).toContain('plugin:@acme/words');
    const read = readBook({ bookId: 'automations', chapter: 'plugin:@acme/words', frontPageInsteadOfChapters: true, teamPlugins: [wordsPackage] });
    expect(read).toMatchObject({ chapter: 'plugin:@acme/words', content: expect.stringContaining('words.initials(name: text)') });
  });
});
