jest.mock('@/lib/trpc', () => ({ trpc: {} }));
// The router's types module does not load outside the app; the enum's values are its names.
jest.mock('#trpc', () => ({ ExternalServiceType: new Proxy({}, { get: (_, name) => name }) }));

import { createElement, type ReactNode } from 'react';
import { ExternalServiceType } from '#trpc';
import { renderToStaticMarkup } from 'react-dom/server';

import type { AdapterDetail } from '../adapter-items';
import { connectLineFor, credentialPrefill, pickedCredential, type AdapterDescription, type DescriptionState } from '../adapter-items';
import { AdapterDetailView } from '../adapter-pane';
import { CredentialMenuList } from '../adapter-use-section';

const SCHEDULE: AdapterDetail = {
  slug: 'cron',
  name: 'Schedule',
  description: '',
  kind: 'built-in',
  reads: false,
  writes: false,
  listensForEvents: true,
  state: 'ready',
  added: null,
  use: { kind: 'listen' },
  credentials: null,
  connectRef: null,
  usedBy: [],
  server: null,
  mcp: null,
};

const AFFINITY: AdapterDetail = {
  ...SCHEDULE,
  slug: 'affinity',
  name: 'Affinity',
  description: 'Affinity CRM records',
  use: { kind: 'connect', line: 'affinity = connect `@lf/affinity` using affinity_main', placeholder: false },
  credentials: [{ id: 'c1', name: 'affinity_main' }],
  connectRef: { kind: 'type', type: ExternalServiceType.AFFINITY },
};

const NO_CREDENTIAL: AdapterDetail = {
  ...AFFINITY,
  use: { kind: 'connect', line: 'affinity = connect `@lf/affinity` using <credential>', placeholder: true },
  credentials: [],
};

const INVALID_SERVER: AdapterDetail = {
  ...SCHEDULE,
  slug: 'acme_crm',
  name: 'acme_crm',
  kind: 'server',
  state: 'invalid',
  use: { kind: 'none' },
  added: { by: 'Alice', on: '2026-12-03T10:00:00.000Z' },
  server: { address: 'https://acme.example.com/lf', lastRead: '2026-12-02T10:00:00.000Z', problem: 'Its manifest is out of date.' },
};

const WITH_USED_BY: AdapterDetail = {
  ...AFFINITY,
  usedBy: [
    { id: 'm1', name: 'deal_triage' },
    { id: 'm2', name: 'weekly_digest' },
  ],
};

const NOT_ASKED: DescriptionState = null;

function render(
  detail: AdapterDetail,
  props: { description?: DescriptionState; pickedCredentialId?: string | null; menu?: ReactNode; onAddCredential?: () => void; onPickCredential?: (id: string) => void } = {},
): string {
  return renderToStaticMarkup(createElement(AdapterDetailView, { detail, description: NOT_ASKED, onPickCredential: () => {}, ...props }));
}

const ready = (value: AdapterDescription): DescriptionState => ({ status: 'ready', value });

const CATALOG: AdapterDescription = {
  state: 'catalog',
  through: { id: 'c1', name: 'affinity_main' },
  listenExample: null,
  events: [
    {
      name: 'Person created',
      description: 'A person was added. Fires once per person, after the record is saved (not on import).',
      fields: [
        { name: 'Fired at', type: 'datetime', description: 'When it happened, in UTC.' },
        { name: 'Person Id', type: 'text', description: null },
      ],
    },
    { name: 'Tick', description: 'Every minute.', fields: null },
  ],
  records: [
    {
      name: 'Person',
      description: 'Someone in your CRM',
      read: true,
      create: true,
      update: false,
      delete: false,
      fields: Array.from({ length: 9 }, (_, i) => ({ name: `field_${i + 1}`, type: 'text', description: null })),
    },
  ],
};

const SCHEDULE_CATALOG: AdapterDescription = {
  state: 'catalog',
  through: null,
  records: [],
  events: [{ name: 'Ticks', description: null, fields: null }],
  listenExample: 'listen to cron-[t:Ticks WHERE t.Schedule == "…"]-> fire `My automation`',
};

const MCP: AdapterDetail = {
  ...AFFINITY,
  slug: 'mcp:s1',
  name: 'mcp.example.com',
  kind: 'mcp',
  use: { kind: 'connect', line: 'mcp = connect `@lf/mcp` using linear', placeholder: false },
  credentials: [{ id: 'm1', name: 'linear' }],
  mcp: { serverId: 's1', credentialCount: 1, address: 'https://mcp.example.com/mcp' },
};

const TWO_CREDENTIALS: AdapterDetail = {
  ...AFFINITY,
  credentials: [
    { id: 'c1', name: 'affinity_main' },
    { id: 'c2', name: 'affinity_sandbox' },
  ],
};

describe('AdapterDetailView', () => {
  it('leaves out what Schedule has none of', () => {
    const html = render(SCHEDULE);
    expect(html).toContain('Built in');
    for (const gone of ['Credentials', 'Use it', 'Used by', 'Server', 'About', 'None yet', 'webhook']) expect(html).not.toContain(gone);
  });

  it('heads the page with the name, its tag and the first sentence only', () => {
    const html = render({ ...AFFINITY, description: 'Affinity CRM records. Read people and companies, and listen for changes.' });
    expect(html).toContain('<h1');
    expect(html).toContain('Affinity CRM records.</p>');
    expect(html.indexOf('Read people and companies')).toBeGreaterThan(html.indexOf('About Affinity'));
  });

  it('keeps the whole description for About, last on the page', () => {
    const html = render({ ...WITH_USED_BY, description: 'Affinity CRM records. Read people and companies.' }, { description: ready(CATALOG) });
    expect(html).toContain('About Affinity');
    expect(html).toContain('Affinity CRM records. Read people and companies.');
    for (const before of ['Use it', 'Listen for', 'Read and write', 'Used by']) expect(html.indexOf(before)).toBeLessThan(html.indexOf('About Affinity'));
  });

  it('leaves About out when the description is one sentence', () => {
    expect(render(AFFINITY)).not.toContain('About');
  });

  it('has no Credentials card: credentials live in the menu', () => {
    const html = render(AFFINITY, { onAddCredential: () => {} });
    expect(html).not.toContain('Credentials');
    expect(html).not.toContain('href="/credentials/');
    expect(html).not.toContain('can see');
  });

  it('keeps the menu on a server whose manifest cannot be read, with its own server section', () => {
    const html = render(INVALID_SERVER, { menu: createElement('span', null, 'MENU') });
    expect(html).toContain('MENU');
    expect(html).toContain('Can&#x27;t be read');
    expect(html).toContain('Listen-Fire server · added by Alice on 3 Dec 2026');
    expect(html).toContain('https://acme.example.com/lf');
    expect(html).toContain('Last read');
    expect(html).toContain('2 Dec 2026');
    expect(html).toContain('Its manifest is out of date.');
  });

  it('links Used by to each automation', () => {
    const html = render(WITH_USED_BY);
    expect(html).toContain('Used by');
    expect(html).toContain('href="/movements/m1"');
    expect(html).toContain('href="/movements/m2"');
    expect(html).toMatch(/<ul[^>]*>(<li[^>]*><a [^>]*>[^<]*<\/a><\/li>){2}<\/ul>/);
  });

  it('marks the section icons as decoration', () => {
    const html = render(WITH_USED_BY);
    for (const svg of html.match(/<svg[^>]*>/g) ?? []) expect(svg).toContain('aria-hidden="true"');
  });
});

describe('Use it', () => {
  it('makes the credential a menu button beside a copy button', () => {
    const html = render(AFFINITY, { onAddCredential: () => {} });
    expect(html).toContain('Use it');
    expect(html).toContain('affinity = connect `@lf/affinity` using ');
    expect(html).toMatch(/<button[^>]*aria-haspopup="menu"[^>]*aria-expanded="false"[^>]*>.*affinity_main/);
    expect(html).toContain('aria-label="Copy"');
    expect(html).not.toContain('role="menu"');
  });

  it('shows the name as text when there is one credential and no way to add another', () => {
    const html = render({ ...AFFINITY, connectRef: null }, { onAddCredential: () => {} });
    expect(html).toContain('affinity_main');
    expect(html).not.toContain('aria-haspopup');
  });

  it('ends the line with a dashed Add credential and no copy button when there is no credential', () => {
    const html = render(NO_CREDENTIAL, { onAddCredential: () => {} });
    expect(html).toMatch(/<button[^>]*border-dashed[^>]*>.*Add credential<\/button>/);
    expect(html).not.toContain('aria-label="Copy"');
    expect(html).not.toContain('&lt;credential&gt;');
  });

  it('keeps the placeholder when the reader cannot add a credential', () => {
    const html = render({ ...NO_CREDENTIAL, connectRef: null }, { onAddCredential: () => {} });
    expect(html).toContain('&lt;credential&gt;');
    expect(html).not.toContain('Add credential');
    expect(html).not.toContain('aria-label="Copy"');
  });

  it('writes the connect line with the picked credential', () => {
    const html = render(TWO_CREDENTIALS, { pickedCredentialId: 'c2' });
    expect(html).toContain('affinity_sandbox');
    expect(html).not.toContain('affinity_main');
  });

  it('keeps the connect line for the oldest by default', () => {
    expect(render(TWO_CREDENTIALS)).toContain('affinity_main');
  });

  it('picks the oldest, in the helpers, when the picked credential is no longer listed', () => {
    const picked = pickedCredential(TWO_CREDENTIALS.credentials, 'gone');
    expect(picked).toEqual({ id: 'c1', name: 'affinity_main' });
    expect(connectLineFor(TWO_CREDENTIALS, picked)).toMatchObject({ kind: 'named', name: 'affinity_main' });
  });

  it("shows Schedule's listen example with a copy button", () => {
    const html = render(SCHEDULE, { description: ready(SCHEDULE_CATALOG) });
    expect(html).toContain('listen to cron-[t:Ticks WHERE t.Schedule == &quot;…&quot;]-&gt; fire `My automation`');
    expect(html).toContain('Use it');
    expect(html).toContain('aria-label="Copy"');
  });

  it("leaves Schedule's example out when there is none, and while reading", () => {
    expect(render(SCHEDULE, { description: ready({ ...SCHEDULE_CATALOG, listenExample: null }) })).not.toContain('Use it');
    expect(render(SCHEDULE, { description: { status: 'loading' } })).not.toContain('Use it');
  });
});

describe('the credential menu', () => {
  const credentials = TWO_CREDENTIALS.credentials ?? [];

  it('ticks the picked credential and ends with Add credential below a divider', () => {
    const html = renderToStaticMarkup(createElement(CredentialMenuList, { credentials, pickedId: 'c2', onPick: () => {}, onAdd: () => {} }));
    expect(html).toMatch(/role="menuitemradio" aria-checked="false"[^>]*>.*affinity_main/);
    expect(html).toMatch(/role="menuitemradio" aria-checked="true"[^>]*>.*affinity_sandbox/);
    expect(html.indexOf('role="separator"')).toBeGreaterThan(html.indexOf('affinity_sandbox'));
    expect(html).toMatch(/role="menuitem"[^>]*>.*Add credential/);
  });

  it('leaves Add credential out when the reader cannot add one', () => {
    const html = renderToStaticMarkup(createElement(CredentialMenuList, { credentials, pickedId: 'c1', onPick: () => {} }));
    expect(html).not.toContain('Add credential');
    expect(html).not.toContain('separator');
  });
});

describe('credentialPrefill', () => {
  it('starts an MCP server credential at its stored address', () => {
    expect(credentialPrefill(MCP)).toEqual({ url: 'https://mcp.example.com/mcp' });
  });

  it('starts any other adapter empty', () => {
    expect(credentialPrefill(AFFINITY)).toBeUndefined();
  });
});

describe('the live sections', () => {
  it('keeps the fixed sections when the live read failed', () => {
    const html = render(AFFINITY, { description: ready({ state: 'failed' }) });
    expect(html).toContain('Couldn&#x27;t read what Affinity offers just now.');
    expect(html).toContain('Use it');
  });

  it('says so while reading, under the fixed sections', () => {
    const html = render(AFFINITY, { description: { status: 'loading' } });
    expect(html).toContain('Reading what Affinity offers…');
    expect(html).toContain('Use it');
  });

  it('says so when the read itself errored', () => {
    expect(render(AFFINITY, { description: { status: 'error' } })).toContain('Couldn&#x27;t read what Affinity offers just now.');
  });

  it('puts one dashed panel in place of the two sections when there is no credential yet', () => {
    const html = render(NO_CREDENTIAL, { description: ready({ state: 'needs-credential' }), onAddCredential: () => {} });
    expect(html).toContain('What you can listen for, read and write');
    expect(html).toContain('Affinity describes these once it has a credential. Add a credential to see them here.');
    expect(html.match(/Add credential<\/button>/g)).toHaveLength(2);
    expect(html).not.toContain('Listen for<');
    expect(html).not.toContain('Read and write');
  });

  it('gives the panel no button when the reader cannot add a credential', () => {
    const html = render({ ...NO_CREDENTIAL, connectRef: null }, { description: ready({ state: 'needs-credential' }), onAddCredential: () => {} });
    expect(html).toContain('Affinity describes these once it has a credential.');
    expect(html).not.toContain('Add a credential to see them here.');
    expect(html).not.toContain('Add credential');
  });

  it("speaks of an MCP server's tools in the panel", () => {
    const html = render({ ...MCP, credentials: [], use: { kind: 'connect', line: 'mcp = connect `@lf/mcp` using <credential>', placeholder: true } }, {
      description: ready({ state: 'needs-credential' }),
    });
    expect(html).toContain('The tools it offers');
    expect(html).toContain('mcp.example.com lists its tools once it has a credential.');
  });

  it('shows each event and record as one closed row: the name, then one grey sentence', () => {
    const html = render(AFFINITY, { description: ready(CATALOG) });
    expect(html).toContain('Listen for');
    expect(html).toMatch(/<summary[^>]*>(?:(?!<\/summary>).)*Person created(?:(?!<\/summary>).)*A person was added\.<\/span><\/span><\/summary>/);
    expect(html).not.toContain('<details open');
    expect(html).toContain('Read and write');
    expect(html).toMatch(/Person<\/span><span[^>]*>Read, create<\/span>/);
    expect(html).not.toContain('Update');
    expect(html).not.toContain('createRecord');
    expect(html).not.toMatch(/connection/i);
  });

  it('lists fields by name and type, with descriptions only one click further', () => {
    const html = render(AFFINITY, { description: ready(CATALOG) });
    expect(html).toContain('Fired at');
    expect(html).toContain('datetime');
    expect(html).not.toContain('When it happened');
    expect(html).not.toContain('after the record is saved');
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*>.*?Fired at/);
    expect(html).not.toMatch(/<button[^>]*>(?:(?!<\/button>).)*Person Id/);
    for (let i = 1; i <= 9; i++) expect(html).toContain(`field_${i}`);
    expect(html).not.toContain('more fields');
  });

  it('cuts a long field type to its cell, with the full type in title', () => {
    const type = 'enum(Prospect, Active customer, Churned, Partner, Investor, Advisor)';
    const catalog: AdapterDescription = {
      ...CATALOG,
      records: [{ ...CATALOG.records[0], fields: [{ name: 'Stage', type, description: null }] }],
    };
    const html = render(AFFINITY, { description: ready(catalog) });
    expect(html).toMatch(new RegExp(`<span title="${type.replace(/[()]/g, '\\$&')}" class="[^"]*\\btruncate\\b[^"]*">`));
  });

  it('clamps a closed row summary to one line, with the full sentence in title', () => {
    const html = render(AFFINITY, { description: ready(CATALOG) });
    expect(html).toMatch(/<span title="A person was added\."[^>]*class="[^"]*\btruncate\b/);
  });

  it('announces the text a field or Details opens', () => {
    const html = render(AFFINITY, { description: ready(CATALOG) });
    const panel = /aria-controls="([^"]+)"/.exec(html)?.[1];
    expect(html).toContain(`id="${panel}" aria-live="polite"`);
  });

  it('offers Details for an item that says more than its row', () => {
    const html = render(AFFINITY, { description: ready(CATALOG) });
    expect(html.match(/>Details<\/button>/g)).toHaveLength(2);
  });

  it('gives a row with nothing to open no disclosure', () => {
    const html = render(AFFINITY, { description: ready(CATALOG) });
    expect(html).not.toMatch(/<summary[^>]*>(?:(?!<\/summary>).)*Tick</);
    expect(html).toContain('Every minute.');
  });

  it('shows Listen for before Read and write', () => {
    const html = render(AFFINITY, { description: ready(CATALOG) });
    expect(html.indexOf('Listen for')).toBeLessThan(html.indexOf('Read and write'));
  });

  it('leaves out Listen for when there are no events', () => {
    const html = render(AFFINITY, { description: ready({ ...CATALOG, state: 'catalog', events: [] }) });
    expect(html).not.toContain('Listen for');
    expect(html).toContain('Read and write');
  });

  it("shows an MCP server's tools as rows, the full description one click further", () => {
    const html = render(MCP, {
      description: ready({
        state: 'tools',
        through: { id: 'm1', name: 'linear' },
        tools: [
          { name: 'create_issue', description: 'Open an issue. Takes a title and a team key.' },
          { name: 'list_teams', description: 'List the teams.' },
        ],
      }),
    });
    expect(html).toContain('Tools it offers');
    expect(html).toMatch(/<summary[^>]*>(?:(?!<\/summary>).)*create_issue(?:(?!<\/summary>).)*Open an issue\.<\/span><\/span><\/summary>/);
    expect(html).toContain('Open an issue. Takes a title and a team key.</p>');
    expect(html).not.toMatch(/<summary[^>]*>(?:(?!<\/summary>).)*list_teams/);
    expect(html).not.toContain('Listen for');
    expect(html).not.toContain('Read and write');
  });

  it('says an MCP server could not be reached', () => {
    expect(render(MCP, { description: ready({ state: 'failed' }) })).toContain('Couldn&#x27;t reach this server just now.');
  });

  it('asks nothing of an adapter whose entry cannot be read', () => {
    expect(render(INVALID_SERVER)).not.toContain('offers');
  });
});
