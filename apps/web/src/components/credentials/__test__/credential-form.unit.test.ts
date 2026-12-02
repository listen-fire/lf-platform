jest.mock('@/lib/trpc', () => ({ trpc: {} }));
// The router's types module does not load outside the app; the enum's values are its names.
jest.mock('#trpc', () => ({ ExternalServiceType: new Proxy({}, { get: (_, name) => name }) }));

import { createElement } from 'react';
import { ExternalServiceType } from '#trpc';
import { renderToStaticMarkup } from 'react-dom/server';

import { ServiceFormView, ServicePicker, type ServiceDescription, type ServiceFormViewProps } from '../credential-form';

const affinity: ServiceDescription = {
  ref: { kind: 'type', type: ExternalServiceType.AFFINITY },
  system: 'Affinity',
  icon: { serviceType: 'AFFINITY' },
  how: 'key',
  fields: [
    { name: 'apiKey', label: 'API key', secret: true, optional: false, kind: 'text' },
    { name: 'baseUrl', label: 'API base URL (optional)', secret: false, optional: true, kind: 'url', help: 'Leave this blank.' },
  ],
  guide: ['Open Settings, then the API section.'],
};

const gmail: ServiceDescription = {
  ref: { kind: 'type', type: ExternalServiceType.GOOGLE_GMAIL },
  system: 'Gmail',
  icon: { serviceType: 'GOOGLE_GMAIL' },
  how: 'sign-in',
  fields: [],
  guide: ['Sign in as the mailbox itself.'],
  alternative: {
    fields: [{ name: 'refreshToken', label: 'Refresh token', secret: true, optional: false, kind: 'text' }],
    guide: ['Paste the refresh token below.'],
  },
};

const moduleKey: ServiceDescription = {
  ref: { kind: 'module', adapterType: 'hubspot', declaredCredential: 'api_key' },
  system: 'Hubspot',
  icon: { letter: 'H' },
  how: 'key',
  fields: [
    { name: 'token', label: 'API token', secret: true, optional: false, kind: 'text' },
    { name: 'workspace', label: 'workspace', secret: false, optional: true, kind: 'text' },
  ],
  guide: [],
};

const valuations: ServiceDescription = {
  ref: { kind: 'type', type: ExternalServiceType.NATIVE_VALUATIONS },
  system: 'Listen-Fire Valuations',
  icon: { serviceType: 'NATIVE_VALUATIONS' },
  how: 'made-by-listen-fire',
  fields: [],
  guide: [],
};

function markup(overrides: Partial<ServiceFormViewProps> & { service: ServiceDescription }): string {
  const props: ServiceFormViewProps = {
    changing: false,
    name: 'affinity',
    onName: () => {},
    fieldValue: () => '',
    onValue: () => {},
    pasting: false,
    onPasting: () => {},
    useField: createElement('span', null, 'use-choice'),
    busy: false,
    error: null,
    canSave: false,
    onSave: () => {},
    onSignIn: () => {},
    onCancel: () => {},
    ...overrides,
  };
  return renderToStaticMarkup(createElement(ServiceFormView, props));
}

/** The input a label names, by the label's `for`. */
function inputLabelled(html: string, label: string): string {
  const id = new RegExp(`<label[^>]*for="([^"]+)"[^>]*>${label}</label>`).exec(html)?.[1];
  if (id === undefined) throw new Error(`no label ${label}`);
  const input = new RegExp(`<input[^>]*id="${id}"[^>]*>`).exec(html)?.[0];
  if (input === undefined) throw new Error(`no input for ${label}`);
  return input;
}

const passwordInputs = (html: string) => html.match(/<input[^>]*type="password"/g) ?? [];

describe('the credential form', () => {
  it('Affinity: a name input and a password input labelled "API key", with its help and guide', () => {
    const html = markup({ service: affinity });
    expect(inputLabelled(html, 'Name')).toContain('value="affinity"');
    expect(inputLabelled(html, 'API key')).toContain('type="password"');
    expect(passwordInputs(html)).toHaveLength(1);
    expect(inputLabelled(html, 'API base URL \\(optional\\)')).toContain('type="url"');
    expect(html).toContain('Leave this blank.');
    expect(html).toContain('Open Settings, then the API section.');
    expect(html).toContain('use-choice');
  });

  it('changing: the name is locked, nobody is asked who may use it, and a secret shows it is kept', () => {
    const html = markup({ service: affinity, changing: true, useField: null });
    expect(inputLabelled(html, 'Name')).toContain('disabled=""');
    expect(html).not.toContain('use-choice');
    expect(inputLabelled(html, 'API key')).toContain('placeholder="Unchanged"');
  });

  it('a sign-in service: a "Sign in with Gmail" button and no password input', () => {
    const html = markup({ service: gmail, name: 'deals' });
    expect(html).toMatch(/<button[^>]*>.*Sign in with Gmail<\/button>/);
    expect(passwordInputs(html)).toHaveLength(0);
    expect(html).toContain('Sign in as the mailbox itself.');
  });

  it('a sign-in with a pasted alternative, chosen: its field and guide, and no sign-in button', () => {
    const html = markup({ service: gmail, name: 'deals', pasting: true });
    expect(inputLabelled(html, 'Refresh token')).toContain('type="password"');
    expect(html).toContain('Paste the refresh token below.');
    expect(html).not.toContain('Sign in with Gmail');
  });

  it('a module static declaration: its non-secret workspace is a text input', () => {
    const html = markup({ service: moduleKey, name: 'team_key' });
    expect(inputLabelled(html, 'workspace')).toContain('type="text"');
    expect(inputLabelled(html, 'API token')).toContain('type="password"');
  });

  it('made by Listen-Fire: a name and who may use it, nothing to enter', () => {
    const html = markup({ service: valuations, name: 'valuations' });
    expect(html).not.toMatch(/<input[^>]*type="(password|url)"/);
    expect(html).toContain('use-choice');
  });

  it('actions are buttons, and there is no link text', () => {
    const html = markup({ service: affinity });
    expect(html).not.toContain('<a ');
    expect(html).toMatch(/<button[^>]*>Save<\/button>/);
  });
});

describe('the service picker', () => {
  it('shows each service as a button with how it connects', () => {
    const html = renderToStaticMarkup(createElement(ServicePicker, { services: [gmail, affinity, valuations], onPick: () => {} }));
    expect(html.match(/<button/g)).toHaveLength(3);
    expect(html).toContain('Sign in');
    expect(html).toContain('Key');
    expect(html).toContain('Made for you');
  });
});
