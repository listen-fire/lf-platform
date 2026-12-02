import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { CredentialRow } from '../credential-row';
import type { ListItem } from '../list-filter';

const item: ListItem = {
  kind: 'credential',
  facts: {
    id: 'c1',
    name: 'affinity',
    system: 'Affinity',
    icon: { serviceType: 'AFFINITY' },
    how: 'key',
    identity: 'API key',
    setBy: { kind: 'person', name: 'Alice Chen' },
    setAt: '2026-11-03T10:00:00.000Z',
    users: { kind: 'only-you' },
    locked: false,
  },
};

function markup(row: ListItem): string {
  return renderToStaticMarkup(createElement(CredentialRow, { item: row, selected: false, href: '/credentials/c1' }));
}

describe('CredentialRow', () => {
  it('shows the name, system, identity, setter, date and who may use it', () => {
    const html = markup(item);
    for (const text of ['affinity', 'Affinity', 'API key', 'Alice Chen', '3 Nov', 'Only you']) {
      expect(html).toContain(text);
    }
  });

  it('carries no secret', () => {
    expect(markup(item)).not.toMatch(/secret|sk-|token/i);
  });

  it('greys a locked row and says Not you', () => {
    const locked: ListItem = { kind: 'credential', facts: { ...item.facts, users: { kind: 'not-you' }, identity: null, locked: true } };
    const html = markup(locked);
    expect(html).toContain('Not you');
    expect(html).toContain('lucide-lock');
    expect(html).toMatch(/font-medium text-gray-400/);
    const open = markup(item);
    expect(open).not.toContain('lucide-lock');
    expect(open).not.toMatch(/font-medium text-gray-400/);
  });

  it('renders no separator or how icon when there is no identity', () => {
    const html = markup({ kind: 'credential', facts: { ...item.facts, identity: null } });
    expect(html).not.toContain('·</span><svg');
    expect(html).not.toContain('lucide-key-round');
    expect(markup(item)).toContain('lucide-key-round');
  });

  it('falls back to the lettered icon for a module', () => {
    const html = markup({ kind: 'credential', facts: { ...item.facts, icon: { letter: 'G' } } });
    expect(html).toContain('>G</div>');
    expect(html).not.toContain('<svg viewBox');
  });

  it('labels a built-in row as built in', () => {
    const html = markup({
      kind: 'built-in',
      facts: { channel: 'email', system: 'Email', identity: 'a@in.listenfire.app', how: 'built-in', users: { kind: 'team' } },
    });
    expect(html).toContain('Built in');
    expect(html).toContain('a@in.listenfire.app');
  });
});
