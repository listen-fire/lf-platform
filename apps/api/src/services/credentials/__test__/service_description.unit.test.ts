import ExternalServiceType from '../../../generated/kysely/automations/ExternalServiceType';
import { services } from '../../../adapters/registry';
import {
  describeModuleCredential,
  describeStoredCredential,
  describeType,
  moduleSystemName,
} from '../service_description';

describe('moduleSystemName', () => {
  it('speaks a slug as words', () => {
    expect(moduleSystemName('acme_crm', null)).toBe('Acme CRM');
  });

  it('prefers the manifest display name', () => {
    expect(moduleSystemName('acme_crm', 'Acme')).toBe('Acme');
  });
});

describe('the name a new credential is given', () => {
  it('is one a program can import, made from the service', () => {
    expect(
      describeStoredCredential({ type: ExternalServiceType.GOOGLE, appId: null, declaredCredential: null }, []).defaultName,
    ).toBe('google_drive');
    expect(describeType(ExternalServiceType.NATIVE_VALUATIONS)?.defaultName).toBe('listen_fire_valuations');
    expect(describeType(ExternalServiceType.AFFINITY)?.defaultName).toBe('affinity');
    expect(
      describeModuleCredential({ install: undefined, adapterType: 'acme_crm', declaredCredential: 'main' }).defaultName,
    ).toBe('acme_crm');
  });
});

describe('describeType', () => {
  it('describes an API key service by its form', () => {
    const description = describeType(ExternalServiceType.AFFINITY);
    expect(description?.how).toBe('key');
    expect(description?.system).toBe('Affinity');
    expect(description?.icon).toEqual({ serviceType: 'AFFINITY' });
    expect(description?.fields[0]).toMatchObject({ name: 'apiKey', label: 'API key', secret: true, optional: false });
    expect(description?.guide.length).toBeGreaterThan(0);
  });

  it('describes a credential Listen-Fire makes itself by where it lives, which may be left blank', () => {
    expect(describeType(ExternalServiceType.NATIVE_VALUATIONS)).toMatchObject({
      how: 'made-by-listen-fire',
      fields: [{ name: 'baseUrl', label: 'Endpoint', secret: false, optional: true, kind: 'url' }],
    });
  });

  it('describes Telegram as the shared bot', () => {
    expect(describeType(ExternalServiceType.TELEGRAM)).toMatchObject({ how: 'shared-bot', fields: [] });
  });

  it('has nothing for a type only an automation can connect', () => {
    expect(describeType(ExternalServiceType.SLACK_QUERY)).toBeUndefined();
  });

  describe('Gmail under its sign-in method', () => {
    afterEach(() => {
      services.gmail = undefined;
    });

    it('signs in and offers a pasted refresh token as the alternative', () => {
      services.gmail = {
        generateInstallUrl: async () => 'https://accounts.example/authorize',
        handleCallback: async () => {},
      } as unknown as NonNullable<typeof services.gmail>;
      const description = describeType(ExternalServiceType.GOOGLE_GMAIL);
      expect(description).toMatchObject({ how: 'sign-in', fields: [] });
      expect(description?.alternative?.fields).toEqual([
        expect.objectContaining({ name: 'refreshToken', secret: true, optional: false }),
      ]);
      expect(description?.alternative?.guide.length).toBeGreaterThan(0);
      // Who to sign in as: the mailbox, not the person.
      expect(description?.guide.join(' ')).toContain('mailbox itself');
    });
  });

  it('offers no Gmail where it signs in but has no OAuth client: the pasted token needs that client', () => {
    services.gmail = undefined;
    expect(describeType(ExternalServiceType.GOOGLE_GMAIL)).toBeUndefined();
  });

  it('has no alternative for a service with one way in', () => {
    expect(describeType(ExternalServiceType.AFFINITY)?.alternative).toBeUndefined();
  });

  describe('Attio follows this server’s OAuth wiring', () => {
    afterEach(() => {
      services.attio = undefined;
    });

    it('asks for an access token when no OAuth app is wired', () => {
      expect(describeType(ExternalServiceType.ATTIO)).toMatchObject({ how: 'key' });
      expect(describeType(ExternalServiceType.ATTIO)?.fields[0]?.name).toBe('accessToken');
    });

    it('is sign-in only when the OAuth app is wired', () => {
      services.attio = {
        generateInstallUrl: async () => 'https://attio.example/authorize',
        handleCallback: async () => {},
      } as unknown as NonNullable<typeof services.attio>;
      expect(describeType(ExternalServiceType.ATTIO)).toMatchObject({ how: 'sign-in', fields: [], guide: [] });
    });
  });
});

describe('describeModuleCredential', () => {
  const install = (credentials: unknown[], displayName?: string) => ({
    adapterType: 'acme_crm',
    manifest: { adapterType: 'acme_crm', ...(displayName !== undefined ? { displayName } : {}), credentials },
  });

  it('reads a static declaration, where an absent secret flag means secret', () => {
    const description = describeModuleCredential({
      install: install([{ name: 'main', kind: 'static', fields: [{ name: 'workspace', secret: false }, { name: 'token' }] }]),
      adapterType: 'acme_crm',
      declaredCredential: 'main',
    });
    expect(description.how).toBe('key');
    expect(description.ref).toEqual({ kind: 'module', adapterType: 'acme_crm', declaredCredential: 'main' });
    expect(description.fields).toEqual([
      { name: 'workspace', label: 'workspace', secret: false, optional: false, kind: 'text' },
      { name: 'token', label: 'token', secret: true, optional: false, kind: 'text' },
    ]);
  });

  it('reads an oauth2 declaration as sign-in', () => {
    const description = describeModuleCredential({
      install: install([
        {
          name: 'main',
          kind: 'oauth2',
          fields: [{ name: 'workspace', secret: false }],
          oauth2: { authorizeUrl: 'https://crm.example.test/a', tokenUrl: 'https://crm.example.test/t' },
        },
      ]),
      adapterType: 'acme_crm',
      declaredCredential: 'main',
    });
    expect(description.how).toBe('sign-in');
    // The address the provider's app must list, or the sign-in cannot come back.
    expect(description.guide.join(' ')).toMatch(/\/remote-adapters\/callback as a redirect URL/);
  });

  it('keeps the fields entered with a sign-in, without the token fields it stores', () => {
    const description = describeModuleCredential({
      install: install([
        {
          name: 'main',
          kind: 'oauth2',
          fields: [{ name: 'workspace', secret: false }, { name: 'access_token' }],
          oauth2: { authorizeUrl: 'https://crm.example.test/a', tokenUrl: 'https://crm.example.test/t' },
        },
      ]),
      adapterType: 'acme_crm',
      declaredCredential: 'main',
    });
    expect(description.how).toBe('sign-in');
    expect(description.fields).toEqual([
      { name: 'workspace', label: 'workspace', secret: false, optional: false, kind: 'text' },
    ]);
  });

  it('uses the manifest display name for the system name and letter', () => {
    const description = describeModuleCredential({
      install: install([{ name: 'main', kind: 'static', fields: [{ name: 'token' }] }], 'Zed'),
      adapterType: 'acme_crm',
      declaredCredential: 'main',
    });
    expect(description.system).toBe('Zed');
    expect(description.icon).toEqual({ letter: 'Z' });
  });

  it('still names a service whose install is gone', () => {
    expect(describeModuleCredential({ install: undefined, adapterType: 'acme_crm', declaredCredential: 'main' })).toMatchObject({
      system: 'Acme CRM',
      fields: [],
      icon: { letter: 'A' },
    });
  });
});

describe('describeStoredCredential', () => {
  const stored = (type: ExternalServiceType, appId: string | null = null, declaredCredential: string | null = null) => ({
    type,
    appId,
    declaredCredential,
  });

  it('describes a stored sign-in this deployment can no longer start as a sign-in', () => {
    const before = services.slack;
    services.slack = undefined;
    try {
      expect(describeType(ExternalServiceType.SLACK)).toBeUndefined();
      expect(describeStoredCredential(stored(ExternalServiceType.SLACK), [])).toMatchObject({
        system: 'Slack',
        how: 'sign-in',
        fields: [],
      });
    } finally {
      services.slack = before;
    }
  });

  describe('a Gmail row of the retired per-user sign-in', () => {
    afterEach(() => {
      services.gmail = undefined;
      delete process.env.GMAIL_CONNECT_METHOD;
    });

    it('is connected again by signing in where this deployment signs in to a mailbox', () => {
      services.gmail = {
        generateInstallUrl: async () => 'https://accounts.example/authorize',
        handleCallback: async () => {},
      } as unknown as NonNullable<typeof services.gmail>;
      expect(describeStoredCredential(stored(ExternalServiceType.GOOGLE_GMAIL, 'gmail-oauth'), [])).toMatchObject({ how: 'sign-in' });
    });

    it('is connected again by naming the mailbox where this deployment is delegated', () => {
      process.env.GMAIL_CONNECT_METHOD = 'delegated';
      expect(describeStoredCredential(stored(ExternalServiceType.GOOGLE_GMAIL, null), [])).toMatchObject({
        how: 'key',
        fields: [expect.objectContaining({ name: 'mailbox' })],
      });
    });
  });

  it('names a module install secret after its module', () => {
    const description = describeStoredCredential(stored(ExternalServiceType.REMOTE, 'acme_crm'), [
      { adapterType: 'acme_crm', manifest: { adapterType: 'acme_crm', displayName: 'Acme' } },
    ]);
    expect(description).toMatchObject({ system: 'Acme', icon: { letter: 'A' }, how: 'key', fields: [] });
  });

  it('reads a module provider credential from its declaration', () => {
    const description = describeStoredCredential(stored(ExternalServiceType.REMOTE, 'acme_crm', 'main'), [
      {
        adapterType: 'acme_crm',
        manifest: { adapterType: 'acme_crm', credentials: [{ name: 'main', kind: 'static', fields: [{ name: 'token' }] }] },
      },
    ]);
    expect(description.ref).toEqual({ kind: 'module', adapterType: 'acme_crm', declaredCredential: 'main' });
    expect(description.fields.map((field) => field.name)).toEqual(['token']);
  });
});
