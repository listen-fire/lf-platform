jest.mock('@/lib/trpc', () => ({ trpc: {} }));
// The router's types module does not load outside the app; the enum's values are its names.
jest.mock('#trpc', () => ({ ExternalServiceType: new Proxy({}, { get: (_, name) => name }) }));

import { createElement } from 'react';
import { ExternalServiceType } from '#trpc';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  fieldsToSend,
  ServiceFormView,
  ServicePicker,
  startingName,
  type ServiceDescription,
  type ServiceFormViewProps,
} from '../credential-form';

const affinity: ServiceDescription = {
  ref: { kind: 'type', type: ExternalServiceType.AFFINITY },
  system: 'Affinity',
  defaultName: 'affinity',
  icon: { serviceType: 'AFFINITY' },
  how: 'key',
  fields: [
    { name: 'apiKey', label: 'API key', secret: true, optional: false, kind: 'text' },
    { name: 'baseUrl', label: 'API base URL', secret: false, optional: true, kind: 'url', help: 'Leave this blank.' },
  ],
  guide: ['Open Settings, then the API section.'],
};

const gmail: ServiceDescription = {
  ref: { kind: 'type', type: ExternalServiceType.GOOGLE_GMAIL },
  system: 'Gmail',
  defaultName: 'gmail',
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
  defaultName: 'hubspot',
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
  defaultName: 'listen_fire_valuations',
  icon: { serviceType: 'NATIVE_VALUATIONS' },
  how: 'made-by-listen-fire',
  fields: [{ name: 'baseUrl', label: 'Endpoint', secret: false, optional: true, kind: 'url' }],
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

/** The input a label names, by the label's `for`; an optional field's label carries its marker after the name. */
function inputLabelled(html: string, label: string): string {
  const id = new RegExp(`<label[^>]*for="([^"]+)"[^>]*>${label}(?:<span[^>]*> \\(optional\\)</span>)?</label>`).exec(html)?.[1];
  if (id === undefined) throw new Error(`no label ${label}`);
  const input = new RegExp(`<input[^>]*id="${id}"[^>]*>`).exec(html)?.[0];
  if (input === undefined) throw new Error(`no input for ${label}`);
  return input;
}

/** The form's top level blocks, in order: the scrolling body, then the footer. */
function topLevelDivs(html: string): string[] {
  const blocks: string[] = [];
  let depth = 0;
  let start = 0;
  const tags = /<div\b|<\/div>/g;
  for (let tag = tags.exec(html); tag !== null; tag = tags.exec(html)) {
    if (tag[0] === '</div>') {
      depth -= 1;
      if (depth === 0) blocks.push(html.slice(start, tags.lastIndex));
    } else {
      if (depth === 0) start = tag.index;
      depth += 1;
    }
  }
  return blocks;
}

// The attribute, not the `disabled:` styling classes every input carries.
const DISABLED = /\sdisabled(=""|\s|>)/;

const passwordInputs = (html: string) => html.match(/<input[^>]*type="password"/g) ?? [];

describe('the credential form', () => {
  it('Affinity: a name input and a password input labelled "API key", with its help and guide', () => {
    const html = markup({ service: affinity });
    expect(inputLabelled(html, 'Name')).toContain('value="affinity"');
    expect(inputLabelled(html, 'API key')).toContain('type="password"');
    expect(passwordInputs(html)).toHaveLength(1);
    // Optional is said beside the label, which stays the field's name.
    expect(inputLabelled(html, 'API base URL<span[^>]*> \\(optional\\)</span>')).toContain('type="url"');
    expect(html).not.toMatch(/>API key<span/);
    expect(html).toContain('Leave this blank.');
    expect(html).toContain('Open Settings, then the API section.');
    expect(html).toContain('use-choice');
  });

  it('changing: the name is locked, nobody is asked who may use it, and a secret shows it is kept', () => {
    // The use choice is handed in as always; changing alone keeps it off the form.
    const html = markup({ service: affinity, changing: true });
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

  it('made by Listen-Fire: a name, its endpoint, who may use it, and no key', () => {
    const html = markup({ service: valuations, name: 'valuations' });
    expect(inputLabelled(html, 'Endpoint')).toContain('type="url"');
    expect(passwordInputs(html)).toHaveLength(0);
    expect(html).toContain('use-choice');
  });

  it('actions are buttons, and there is no link text', () => {
    const html = markup({ service: affinity });
    expect(html).not.toContain('<a ');
    expect(html).toMatch(/<button[^>]*>Save<\/button>/);
  });
});

describe('the name the form starts with', () => {
  it("a new credential starts with the service's importable default; a changed one keeps its own", () => {
    expect(startingName({ service: valuations, changing: undefined })).toBe('listen_fire_valuations');
    expect(startingName({ service: valuations, changing: { id: 'c1', name: 'Old Valuations', service: valuations } })).toBe(
      'Old Valuations',
    );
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

describe('what a save sends', () => {
  const fields = affinity.fields.concat([
    { name: 'webhookSignatureKey', label: 'Webhook signature key', secret: true, optional: true, kind: 'text' },
  ]);

  it('a change sends only what was typed: a blank secret is kept, an emptied field is cleared, untouched ones are left out', () => {
    expect(
      fieldsToSend({ fields, edits: { apiKey: '', baseUrl: '', webhookSignatureKey: ' new-key ' }, changing: true }),
    ).toEqual({ baseUrl: '', webhookSignatureKey: 'new-key' });
    expect(fieldsToSend({ fields, edits: {}, changing: true })).toEqual({});
  });

  it('a new credential sends what was filled in, and nothing blank', () => {
    expect(fieldsToSend({ fields, edits: { apiKey: 'k', baseUrl: '  ' }, changing: false })).toEqual({ apiKey: 'k' });
  });

  it('sends only the fields on the form', () => {
    expect(fieldsToSend({ fields: affinity.fields, edits: { apiKey: 'k', refreshToken: 't' }, changing: false })).toEqual({ apiKey: 'k' });
  });
});

describe('an MCP address that opens the server by itself', () => {
  it('shows the team warning with a way to go ahead or cancel, in place of Save', () => {
    const html = markup({
      service: affinity,
      addressWarning: { onGoAhead: () => {}, onCancel: () => {} },
    });
    expect(html).toContain('Everyone on the team will see this address.');
    expect(html).toContain('Save anyway');
    expect(html).not.toContain('>Save<');
  });

  it('shows the warning in the footer beside its buttons, not at the end of the scrolling form', () => {
    const [body, footer] = topLevelDivs(markup({ service: affinity, addressWarning: { onGoAhead: () => {}, onCancel: () => {} } }));
    expect(body).toContain('overflow-y-auto');
    expect(body).not.toContain('Everyone on the team');
    expect(footer).toContain('Everyone on the team will see this address.');
    expect(footer).toMatch(/Everyone on the team will see this address\. Save it anyway\?<\/div>.*>Cancel<\/button>.*>Save anyway<\/button>/);
  });

  it('locks every field while a save is in flight, so an answer cannot be about another address', () => {
    const html = markup({ service: affinity, busy: true });
    expect(inputLabelled(html, 'API key')).toMatch(DISABLED);
    expect(inputLabelled(html, 'API base URL')).toMatch(DISABLED);
  });

  it('locks every field while the warning waits for a yes', () => {
    const html = markup({ service: affinity, addressWarning: { onGoAhead: () => {}, onCancel: () => {} } });
    expect(inputLabelled(html, 'API key')).toMatch(DISABLED);
  });

  it('leaves the fields editable otherwise', () => {
    expect(inputLabelled(markup({ service: affinity }), 'API key')).not.toMatch(DISABLED);
  });

  it('words the warning plainly', () => {
    const html = markup({ service: affinity, addressWarning: { onGoAhead: () => {}, onCancel: () => {} } });
    expect(html).toContain('so a key may be inside it.');
  });

  it('shows no warning otherwise', () => {
    const html = markup({ service: affinity });
    expect(html).not.toContain('Everyone on the team');
    expect(html).toContain('>Save<');
  });
});
