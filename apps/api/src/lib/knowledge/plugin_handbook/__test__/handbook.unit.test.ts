import type { ChapterId } from '../types';

import { readBook, getLibraryShelf } from '../../library';
import { pluginHandbook } from '../index';

// Each marker sits late in its chapter, so a rendered chapter that still holds
// it survived over-escaping, which silently truncates a template string.
const MARKERS: Record<ChapterId, string> = {
  overview: 'Another team never sees it',
  manifest: 'one of several',
  invoke: 'the platform keeps it no longer than that',
  serving: 'unless the\ninstaller names a different header',
  installing: 'are not supported\n  yet',
};

describe('plugin_handbook on the Library shelf', () => {
  it("the shelf serves 'plugin-authoring' as available", () => {
    const book = getLibraryShelf().find((b) => b.bookId === 'plugin-authoring');
    expect(book?.status).toBe('available');
    expect(book?.chapters.map((c) => c.id)).toEqual(['overview', 'manifest', 'invoke', 'serving', 'installing']);
  });

  it.each(Object.keys(MARKERS) as ChapterId[])("plugin chapter '%s' renders whole", (chapter) => {
    const res = readBook({ bookId: 'plugin-authoring', chapter });
    const content = 'content' in res ? res.content : '';
    expect(content.length).toBeGreaterThan(400);
    expect(content).toContain(MARKERS[chapter]);
  });

  it('every chapter balances its code fences', () => {
    for (const c of Object.values(pluginHandbook.chapters)) {
      expect((c.content.match(/```/g) ?? []).length % 2).toBe(0);
    }
  });

  it('every intent entry routes to a registered chapter', () => {
    for (const e of pluginHandbook.intentIndex) expect(pluginHandbook.chapters[e.chapter]).toBeDefined();
  });

  it('shows the import line the checker accepts', () => {
    expect(pluginHandbook.chapters.installing.content).toContain('import { `@acme/words` as words } from plugins');
  });
});
