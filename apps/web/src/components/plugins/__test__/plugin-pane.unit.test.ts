jest.mock('@/lib/trpc', () => ({ trpc: {} }));

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import type { PluginDetail } from '../plugin-items';
import { PluginDetailView } from '../plugin-pane';

const TEAM_WORDS: PluginDetail = {
  package: '@acme/words',
  description: 'Word tools',
  origin: 'team',
  slug: 'words',
  pluginCount: 2,
  pluginNames: ['initials', 'is-short'],
  state: 'ready',
  kind: null,
  reason: null,
  importLine: 'import { `@acme/words` as words } from plugins',
  plugins: [
    {
      call: 'words.initials',
      signature: 'words.initials(name)',
      description: 'The initials of a name',
      args: [{ name: 'name', type: 'text', required: true }],
      output: 'text',
      priced: false,
    },
    {
      call: 'words.isShort',
      signature: 'words.isShort(text)',
      description: null,
      args: [{ name: 'text', type: 'text', required: true }, { name: 'limit', type: 'number', required: false }],
      output: null,
      priced: true,
    },
  ],
  team: { slug: 'words', baseUrl: 'https://words.example.com/lf', fetchedAt: '2026-12-02T09:00:00.000Z', addedOn: '2026-12-03T10:00:00.000Z' },
};

const BUNDLED: PluginDetail = {
  ...TEAM_WORDS,
  package: '@lf/web',
  origin: 'bundled',
  slug: null,
  description: null,
  plugins: [TEAM_WORDS.plugins[0]!],
  team: null,
};

const render = (detail: PluginDetail, menu?: string) => renderToStaticMarkup(createElement(PluginDetailView, { detail, ...(menu === undefined ? {} : { menu: createElement('button', null, menu) }) }));

describe('PluginDetailView', () => {
  it("shows each call as a block in the language's spelling, and the server last", () => {
    const html = render(TEAM_WORDS);
    expect(html).toContain('words.isShort(text)');
    expect(html).toContain('words.initials(name)');
    expect(html).toContain('Use it in an automation');
    expect(html).toContain('added on 3 Dec 2026');
    expect(html.indexOf('Server')).toBeGreaterThan(html.indexOf('words.isShort(text)'));
    for (const gone of ['From', 'Read from its server', 'Typed by hand', 'Bundled with Listen-Fire', 'Manage']) expect(html).not.toContain(gone);
  });

  it('marks a call that costs money', () => {
    const html = render(TEAM_WORDS);
    expect(html.split('Costs money to run')).toHaveLength(2);
    expect(html.indexOf('Costs money to run')).toBeGreaterThan(html.indexOf('words.isShort(text)'));
    expect(html.indexOf('Costs money to run')).toBeLessThan(html.indexOf('limit: number'));
    expect(html).toContain('limit: number (optional)');
  });

  it('shows no Server section for a bundled package', () => {
    const html = render(BUNDLED);
    expect(html).not.toContain('Server');
    expect(html).not.toContain('Address');
    expect(html).toContain('Built in');
    expect(html).toContain('words.initials(name)');
  });

  it('puts the menu in the header, before any section', () => {
    const html = render(TEAM_WORDS, 'MENU');
    expect(html.indexOf('MENU')).toBeGreaterThan(-1);
    expect(html.indexOf('MENU')).toBeLessThan(html.indexOf('Use it in an automation'));
  });
});
