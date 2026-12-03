jest.mock('@/lib/trpc', () => ({ trpc: {} }));
// The router's types module does not load outside the app; the enum's values are its names.
jest.mock('#trpc', () => ({ ExternalServiceType: new Proxy({}, { get: (_, name) => name }) }));

import { createElement, type ReactNode } from 'react';
import { ExternalServiceType } from '#trpc';
import { renderToStaticMarkup } from 'react-dom/server';

import type { AdapterDetail } from '../adapter-items';
import { connectLineFor, credentialPrefill, pickedCredential, type AdapterDescription, type DescriptionState } from '../adapter-items';
import { AdapterDetailView } from '../adapter-pane';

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
  use: { kind: 'connect', line: 'connect `@lf/affinity` using <credential>', placeholder: true },
  credentials: [{ id: 'c1', name: 'affinity_main' }],
  connectRef: { kind: 'type', type: ExternalServiceType.AFFINITY },
};

const INVALID_SERVER: AdapterDetail = {
  ...SCHEDULE,
  slug: 'acme_crm',
  name: 'acme_crm',
  kind: 'server',
  state: 'invalid',
  added: { by: 'Alice', on: '2026-12-03T10:00:00.000Z' },
  server: { address: 'https://acme.example.com/lf', lastRead: null, problem: 'Its manifest is out of date.' },
};

const WITH_USED_BY: AdapterDetail = { ...AFFINITY, usedBy: [{ id: 'm1', name: 'deal_triage' }] };

const NOT_ASKED: DescriptionState = null;

function render(
  detail: AdapterDetail,
  props: { description?: DescriptionState; pickedCredentialId?: string | null; menu?: ReactNode; onAddCredential?: () => void } = {},
): string {
  return renderToStaticMarkup(createElement(AdapterDetailView, { detail, description: NOT_ASKED, ...props }));
}

const ready = (value: AdapterDescription): DescriptionState => ({ status: 'ready', value });

const CATALOG: AdapterDescription = {
  state: 'catalog',
  through: { id: 'c1', name: 'affinity_main' },
  listenExample: null,
  events: [
    {
      name: 'Person created',
      description: 'A person was added.',
      fields: [{ name: 'Fired at', type: 'datetime', description: 'When it happened' }],
    },
  ],
  records: [
    {
      name: 'Person',
      description: 'Someone in your CRM',
      read: true,
      create: true,
      update: false,
      delete: false,
      fields: [{ name: 'email', type: 'text', description: null }],
      moreFields: 3,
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
  use: { kind: 'connect', line: 'connect `@lf/mcp` using linear', placeholder: false },
  credentials: [{ id: 'm1', name: 'linear' }],
  mcp: { serverId: 's1', credentialCount: 1, address: 'https://mcp.example.com/mcp' },
};

const TWO_CREDENTIALS: AdapterDetail = {
  ...AFFINITY,
  use: { kind: 'connect', line: 'affinity = connect `@lf/affinity` using affinity_main', placeholder: false },
  credentials: [
    { id: 'c1', name: 'affinity_main' },
    { id: 'c2', name: 'affinity_sandbox' },
  ],
};

describe('AdapterDetailView', () => {
  it('leaves out what Schedule has none of', () => {
    const html = render(SCHEDULE);
    expect(html).toContain('Built in');
    for (const gone of ['Credentials', 'Used by', 'Server', 'None yet', 'No connect line', 'webhook']) expect(html).not.toContain(gone);
  });

  it('links each credential and offers Add credential', () => {
    const html = render(AFFINITY, { onAddCredential: () => {} });
    expect(html).toContain('href="/credentials/c1"');
    expect(html).toContain('Add credential');
    expect(html).toContain('Use it in an automation');
    expect(html).not.toMatch(/connection/i);
  });

  it('keeps the menu on a server whose manifest cannot be read', () => {
    const html = render(INVALID_SERVER, { menu: createElement('span', null, 'MENU') });
    expect(html).toContain('MENU');
    expect(html).toContain('Can&#x27;t be read');
    expect(html).toContain('Listen-Fire server · added by Alice on 3 Dec 2026');
    expect(html).toContain('https://acme.example.com/lf');
    expect(html).not.toContain('Typed by hand');
    expect(html).not.toContain('Read from its server');
  });

  it('links Used by to each automation', () => {
    const html = render(WITH_USED_BY);
    expect(html).toContain('Used by');
    expect(html).toContain('href="/movements/m1"');
  });

  it('shows only the Add credential button for an empty list', () => {
    const html = render({ ...AFFINITY, credentials: [] }, { onAddCredential: () => {} });
    expect(html).toContain('Credentials');
    expect(html).toContain('Add credential');
    expect(html).not.toContain('None yet');
  });

  it('leaves the Credentials section out when none can be added and none exist', () => {
    const html = render({ ...AFFINITY, credentials: [], connectRef: null }, { onAddCredential: () => {} });
    expect(html).not.toContain('Credentials');
    expect(html).not.toContain('None yet');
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

describe('AdapterDetailView live sections', () => {
  it('keeps the fixed sections when the live read failed', () => {
    const html = render(AFFINITY, { description: ready({ state: 'failed' }) });
    expect(html).toContain('Couldn&#x27;t read what Affinity offers just now.');
    expect(html).toContain('Credentials');
    expect(html).toContain('Use it in an automation');
  });

  it('says so while reading', () => {
    expect(render(SCHEDULE, { description: { status: 'loading' } })).toContain('Reading what Schedule offers…');
  });

  it('says so when the read itself errored', () => {
    expect(render(AFFINITY, { description: { status: 'error' } })).toContain('Couldn&#x27;t read what Affinity offers just now.');
  });

  it('asks for a credential instead of the two sections', () => {
    const html = render({ ...AFFINITY, credentials: [] }, { description: ready({ state: 'needs-credential' }) });
    expect(html).toContain('Add a credential to see what Affinity offers.');
    expect(html).not.toContain('Listen for');
    expect(html).not.toContain('Read and write');
    expect(html).not.toContain('can see');
  });

  it("lists events and record types in the reader's words", () => {
    const html = render(AFFINITY, { description: ready(CATALOG) });
    expect(html).toContain('Listen for');
    expect(html).toContain('Person created');
    expect(html).toContain('Fired at');
    expect(html).toContain('Read and write');
    expect(html).toContain('Create');
    expect(html).toContain('Read');
    expect(html).not.toContain('Update');
    expect(html).not.toContain('Delete');
    expect(html).toContain('+3 more fields');
    expect(html).not.toContain('createRecord');
    expect(html).not.toContain('webhook');
    expect(html).not.toMatch(/connection/i);
  });

  it('shows Listen for before Read and write, each label at the top of its row', () => {
    const html = render(AFFINITY, { description: ready(CATALOG) });
    expect(html.indexOf('Listen for')).toBeLessThan(html.indexOf('Read and write'));
    for (const label of ['Listen for', 'Read and write']) {
      const row = new RegExp(`<div class="([^"]*)"><div[^>]*>${label}</div>`).exec(html)?.[1];
      expect(row?.split(' ')).toContain('items-start');
    }
  });

  it('cuts a long credential name to its card, with the whole name on hover', () => {
    const name = 'affinity_with_a_deliberately_very_long_credential_name_for_truncation';
    const html = render({ ...AFFINITY, credentials: [{ id: 'c1', name }] });
    const chip = new RegExp(`<a[^>]*href="/credentials/c1"[^>]*>${name}</a>`).exec(html)?.[0];
    expect(chip).toContain(`title="${name}"`);
    const classes = /class="([^"]*)"/.exec(chip ?? '')?.[1]?.split(' ');
    expect(classes).toEqual(expect.arrayContaining(['truncate', 'max-w-full', 'min-w-0']));
  });

  it('leaves out Listen for when there are no events', () => {
    const html = render(AFFINITY, { description: ready({ ...CATALOG, state: 'catalog', events: [] }) });
    expect(html).not.toContain('Listen for');
    expect(html).toContain('Read and write');
  });

  it("shows Schedule's listen example with a copy button", () => {
    const html = render(SCHEDULE, { description: ready(SCHEDULE_CATALOG) });
    expect(html).toContain('listen to cron-[t:Ticks WHERE t.Schedule == &quot;…&quot;]-&gt; fire `My automation`');
    expect(html).toContain('Use it in an automation');
    expect(html).toContain('aria-label="Copy"');
  });

  it("leaves Schedule's example out when there is none, and while reading", () => {
    expect(render(SCHEDULE, { description: ready({ ...SCHEDULE_CATALOG, listenExample: null }) })).not.toContain('Use it in an automation');
    expect(render(SCHEDULE, { description: { status: 'loading' } })).not.toContain('Use it in an automation');
  });

  it("shows an MCP server's tools and not the catalog sections", () => {
    const html = render(MCP, {
      description: ready({ state: 'tools', through: { id: 'm1', name: 'linear' }, tools: [{ name: 'create_issue', description: 'Open an issue' }] }),
    });
    expect(html).toContain('Tools it offers');
    expect(html).toContain('create_issue');
    expect(html).toContain('Open an issue');
    expect(html).not.toContain('Listen for');
    expect(html).not.toContain('Read and write');
  });

  it('says an MCP server could not be reached', () => {
    expect(render(MCP, { description: ready({ state: 'failed' }) })).toContain('Couldn&#x27;t reach this server just now.');
  });

  it('asks nothing of an adapter whose entry cannot be read', () => {
    const html = render(INVALID_SERVER);
    expect(html).not.toContain('offers');
    expect(html).not.toContain('can see');
  });
});

describe('the credential picker', () => {
  it('heads the live sections with the credential and no menu when there is one', () => {
    const html = render(AFFINITY, { description: ready(CATALOG) });
    expect(html).toContain('What');
    expect(html).toContain('affinity_main');
    expect(html).toContain('can see');
    expect(html).not.toContain('<select');
  });

  it('offers every credential the reader may use when there are several, the oldest picked', () => {
    const html = render(TWO_CREDENTIALS, { description: ready(CATALOG) });
    expect(html).toContain('<select');
    expect(html).toContain('<option value="c1" selected="">affinity_main</option>');
    expect(html).toContain('<option value="c2">affinity_sandbox</option>');
    expect(html).toContain('can see');
  });

  it('shows the picked credential selected', () => {
    const html = render(TWO_CREDENTIALS, { description: ready(CATALOG), pickedCredentialId: 'c2' });
    expect(html).toContain('<option value="c2" selected="">affinity_sandbox</option>');
    expect(html).toContain('<option value="c1">affinity_main</option>');
  });

  it('heads MCP tools the same way', () => {
    const html = render(MCP, { description: { status: 'loading' } });
    expect(html).toContain('linear');
    expect(html).toContain('can see');
  });

  it('writes the connect line with the picked credential', () => {
    const html = render(TWO_CREDENTIALS, { pickedCredentialId: 'c2' });
    expect(html).toContain('connect `@lf/affinity` using affinity_sandbox');
    expect(html).not.toContain('using affinity_main');
  });

  it('keeps the connect line for the oldest by default', () => {
    expect(render(TWO_CREDENTIALS)).toContain('using affinity_main');
  });

  it('falls back to the oldest when the picked credential is no longer listed', () => {
    expect(pickedCredential(TWO_CREDENTIALS.credentials, 'gone')).toEqual({ id: 'c1', name: 'affinity_main' });
    expect(connectLineFor(TWO_CREDENTIALS, pickedCredential(TWO_CREDENTIALS.credentials, 'gone'))).toContain('using affinity_main');
  });

  it('leaves a placeholder line as it is', () => {
    expect(connectLineFor(AFFINITY, null)).toBe('connect `@lf/affinity` using <credential>');
  });
});
