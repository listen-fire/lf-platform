import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { CredentialDetailView, type CredentialDetail } from '../credential-detail';

const key: CredentialDetail = {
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
  fields: [{ name: 'apiKey', label: 'API key', secret: true }],
  status: null,
  permissions: null,
  programLines: ['connect `@lf/affinity` using affinity'],
  usedBy: { automations: [{ id: 'a1', name: 'CRM sync' }], movements: [{ id: 'm1', name: 'deal_triage' }] },
  actions: ['replace-key', 'delete'],
  // What the form is built from; the pane itself never reads it.
  service: null,
};

const signIn: CredentialDetail = {
  ...key,
  id: 'c2',
  name: 'deal_flow_gmail',
  system: 'Gmail',
  icon: { serviceType: 'GOOGLE_GMAIL' },
  how: 'sign-in',
  identity: 'deals@northfield.vc',
  users: { kind: 'team' },
  fields: [],
  status: 'signed-in',
  permissions: ['read', 'send'],
  programLines: ['connect `@lf/gmail` using deal_flow_gmail'],
  actions: ['reconnect', 'delete'],
};

const locked: CredentialDetail = {
  ...key,
  id: 'c3',
  name: 'partner_granola',
  system: 'Granola',
  icon: { serviceType: 'GRANOLA' },
  identity: null,
  setBy: { kind: 'person', name: 'Ben Okafor' },
  users: { kind: 'not-you' },
  locked: true,
  fields: [],
  programLines: [],
  usedBy: { automations: [], movements: [] },
  actions: [],
};

// A sign-in a team migration wrote without its secret: it cannot be read, and offers what a healthy sign-in does.
const shell: CredentialDetail = { ...signIn, id: 'c4', identity: null, status: 'needs-reconnect', permissions: null };

function markup(detail: CredentialDetail): string {
  return renderToStaticMarkup(createElement(CredentialDetailView, { detail, onAction: () => {}, onChangeUse: () => {} }));
}

describe('CredentialDetailView', () => {
  it('shows a key as dots with a Replace key button, and Change as a button', () => {
    const html = markup(key);
    expect(html).toContain('••••••••••••');
    expect(html).toMatch(/<button[^>]*>(?:(?!<\/button>).)*Replace key/);
    expect(html).toMatch(/<button[^>]*>(?:(?!<\/button>).)*Change<\/button>/);
    expect(html).not.toMatch(/<a [^>]*>(?:(?!<\/a>).)*Change/);
    expect(html).toContain('aria-label="More"');
  });

  it('shows the program line and what uses it', () => {
    const html = markup(key);
    expect(html).toContain('connect `@lf/affinity` using affinity');
    expect(html).toContain('href="/automations/a1"');
    expect(html).toContain('href="/movements/m1"');
  });

  it('shows a sign-in as signed in, with its account and permissions', () => {
    const html = markup(signIn);
    expect(html).toContain('Signed in');
    expect(html).toContain('deals@northfield.vc');
    expect(html).toContain('Read, send');
    expect(html).toMatch(/<button[^>]*>(?:(?!<\/button>).)*Reconnect/);
  });

  it('shows a locked credential its set-by and use alone', () => {
    const html = markup(locked);
    expect(html).toContain('Ben Okafor');
    expect(html).toContain('May use it');
    for (const absent of ['Program', 'Used by', 'API key', 'Replace key', 'aria-label="More"']) {
      expect(html).not.toContain(absent);
    }
  });

  it('offers a shell row a Reconnect and does not call it signed in', () => {
    const html = markup(shell);
    expect(html).toMatch(/<button[^>]*>(?:(?!<\/button>).)*Reconnect/);
    expect(html).not.toContain('Signed in');
  });

  it('names an unreadable key by its state, not by a reconnect it does not offer', () => {
    const html = markup({ ...key, status: 'needs-reconnect' });
    expect(html).toContain('Can&#x27;t be read');
    expect(html).not.toContain('Needs reconnecting');
    expect(markup(shell)).toContain('Needs reconnecting');
  });

  it('says nothing that explains or reassures', () => {
    for (const detail of [key, signIn, locked, shell]) {
      const html = markup(detail);
      for (const phrase of ['never shown', "can't be shown", 'can&#x27;t be shown', 'Listen-Fire holds']) {
        expect(html).not.toContain(phrase);
      }
    }
  });
});
