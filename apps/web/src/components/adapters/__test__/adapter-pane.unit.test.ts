jest.mock('@/lib/trpc', () => ({ trpc: {} }));
// The router's types module does not load outside the app; the enum's values are its names.
jest.mock('#trpc', () => ({ ExternalServiceType: new Proxy({}, { get: (_, name) => name }) }));

import { createElement, type ReactNode } from 'react';
import { ExternalServiceType } from '#trpc';
import { renderToStaticMarkup } from 'react-dom/server';

import type { AdapterDetail } from '../adapter-items';
import { credentialPrefill } from '../adapter-items';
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

function render(detail: AdapterDetail, props: { menu?: ReactNode; onAddCredential?: () => void } = {}): string {
  return renderToStaticMarkup(createElement(AdapterDetailView, { detail, ...props }));
}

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
  const MCP: AdapterDetail = { ...AFFINITY, kind: 'mcp', mcp: { serverId: 's1', credentialCount: 1, address: 'https://mcp.example.com/mcp' } };

  it('starts an MCP server credential at its stored address', () => {
    expect(credentialPrefill(MCP)).toEqual({ url: 'https://mcp.example.com/mcp' });
  });

  it('starts any other adapter empty', () => {
    expect(credentialPrefill(AFFINITY)).toBeUndefined();
  });
});
