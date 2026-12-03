// A module installed, refreshed and removed by its address, against a real
// database and the fake words server over its wire.

import { randomUUID } from 'node:crypto';

import type { PluginModuleDefinition } from 'module-kit';

import type { TeamId } from '../../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../../generated/kysely/core/User';

import ExternalServiceType from '../../../../../generated/kysely/automations/ExternalServiceType';
import { getAutomationsQb, getCoreQb } from '../../../../../lib/kysely';
import { FAKE_PLUGIN_TOKEN, WORDS_MODULE, startFakePluginServer, type FakePluginServer } from '../../../../../scripts/dev/fake_plugin_server';

jest.mock('../../../../credentials/credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));
jest.mock('../../../../../interfaces/access_route', () => ({
  ...jest.requireActual('../../../../../interfaces/access_route'),
  connectionUnseen: async () => false,
}));

import { persistCredential } from '../../../../credentials/persist_credential';
import { mintRemoteCredential } from '../../../../credentials/remote_credential';
import { installModuleByAddress, previewModule, refreshModule, removeModule } from '../by_address';
import { installRemoteAdapterFromManifest } from '../install';
import { RemoteAdapterManifestInput } from '../manifest';
import { moduleKindOf } from '../module_checks';
import type { ServerAddress } from '../read_server';
import { getRemoteAdapter, linkRemoteAdapterCredential, parseStoredManifest } from '../store';

const TEAM = [{ kind: 'team' as const }];
const userId = randomUUID() as UserId;

let teamId: TeamId;
let words: FakePluginServer;
let server: ServerAddress;

const addressOf = (baseUrl: string): ServerAddress => ({ baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN });

function withPlugin(name: string): PluginModuleDefinition {
  const [first] = WORDS_MODULE.plugins;
  if (first === undefined) throw new Error('the words module declares no plugin');
  return { ...WORDS_MODULE, plugins: [...WORDS_MODULE.plugins, { ...first, signature: { ...first.signature, name } }] };
}

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: teamId, name: `by-address-${teamId.slice(0, 8)}` } as any)
    .execute();
});

beforeEach(async () => {
  words = await startFakePluginServer();
  server = addressOf(words.baseUrl);
});

afterEach(async () => {
  await words.close();
  await getAutomationsQb(['remote_adapter']).deleteFrom('remote_adapter').where('team_id', '=', teamId).execute();
  await getAutomationsQb(['external_service_credentials'])
    .deleteFrom('external_service_credentials')
    .where('team_id', '=', teamId)
    .execute();
});

afterAll(async () => {
  await getCoreQb(['team']).deleteFrom('team').where('id', '=', teamId).execute();
});

describe('a module by its address', () => {
  it('previews the words server', async () => {
    const preview = await previewModule({ teamId, server });
    expect(preview).toMatchObject({
      ok: true,
      problems: [],
      offer: {
        slug: 'words',
        connections: null,
        plugins: {
          package: '@acme/words',
          importLine: 'import { `@acme/words` as words } from plugins',
          plugins: expect.arrayContaining([
            expect.objectContaining({ call: 'words.initials', args: [{ name: 'name', type: 'text', required: true }] }),
            expect.objectContaining({ call: 'words.isShort' }),
          ]),
        },
      },
    });
  });

  it('installs from the fetched manifest, never a typed one', async () => {
    await installModuleByAddress({ teamId, userId, server, use: TEAM });
    const row = await getRemoteAdapter({ teamId, adapterType: 'words' });
    const stored = row === null ? undefined : parseStoredManifest(row);
    expect(stored).toMatchObject({ ok: true, manifest: { plugins: { package: '@acme/words' }, baseUrl: server.baseUrl } });
    expect(stored?.ok === true ? moduleKindOf(stored.manifest) : undefined).toBe('plugin');
    expect(row?.manifest_fetched_at).not.toBeNull();
    expect(row?.credentials_id).not.toBeNull();
  });

  it('refuses a second install of one slug', async () => {
    await installModuleByAddress({ teamId, userId, server, use: TEAM });
    await expect(installModuleByAddress({ teamId, userId, server, use: TEAM })).rejects.toMatchObject({
      // The same server also serves the package the first install holds.
      problems: expect.arrayContaining([expect.objectContaining({ kind: 'slug-installed' })]),
    });
  });

  it('names a server that cannot be read, and stores nothing', async () => {
    await expect(installModuleByAddress({ teamId, userId, server: { ...server, secret: 'wrong' }, use: TEAM })).rejects.toMatchObject({
      failure: { kind: 'secret-refused' },
    });
    expect(await getRemoteAdapter({ teamId, adapterType: 'words' })).toBeNull();
  });
});

describe("an install's connection name", () => {
  const connectionNamed = (name: string) =>
    getAutomationsQb(['external_service_credentials'])
      .selectFrom('external_service_credentials')
      .where('team_id', '=', teamId)
      .where('name', '=', name)
      .select(['id', 'app_id'])
      .executeTakeFirst();

  it("refuses a name another module's secret holds, shown in the preview, and leaves that secret", async () => {
    const { credentialsId } = await mintRemoteCredential({ teamId, adapterType: 'acme_crm', displayName: 'words', secret: 'crm-secret', use: TEAM });

    const preview = await previewModule({ teamId, server });
    expect(preview).toMatchObject({ ok: true, problems: [expect.objectContaining({ kind: 'connection-name-taken' })] });
    await expect(installModuleByAddress({ teamId, userId, server, use: TEAM })).rejects.toMatchObject({
      problems: [expect.objectContaining({ kind: 'connection-name-taken' })],
    });

    expect(await connectionNamed('words')).toEqual({ id: credentialsId, app_id: 'acme_crm' });
    expect(await getRemoteAdapter({ teamId, adapterType: 'words' })).toBeNull();
  });

  it('refuses a name a connection of another kind holds, by name', async () => {
    await persistCredential({ teamId, userId: null, name: 'attio key', type: ExternalServiceType.ATTIO, credentials: { apiKey: 'k' }, use: TEAM });

    const preview = await previewModule({ teamId, server, displayName: 'attio key' });
    expect(preview).toMatchObject({ ok: true, problems: [expect.objectContaining({ kind: 'connection-name-taken' })] });
    await expect(installModuleByAddress({ teamId, userId, server, displayName: 'attio key', use: TEAM })).rejects.toMatchObject({
      problems: [expect.objectContaining({ kind: 'connection-name-taken' })],
    });
  });

  it('replaces the secret the module left behind when it was removed', async () => {
    await installModuleByAddress({ teamId, userId, server, use: TEAM });
    const before = await connectionNamed('words');
    await removeModule({ teamId, slug: 'words' });

    expect(await previewModule({ teamId, server })).toMatchObject({ ok: true, problems: [] });
    await installModuleByAddress({ teamId, userId, server, use: TEAM });

    const after = await connectionNamed('words');
    expect(after?.app_id).toBe('words');
    expect(after?.id).not.toBe(before?.id);
    expect((await getRemoteAdapter({ teamId, adapterType: 'words' }))?.credentials_id).toBe(after?.id);
  });
});

describe('refreshing a module', () => {
  it('stores what the server answers now', async () => {
    await installModuleByAddress({ teamId, userId, server, use: TEAM });
    const port = Number(new URL(words.baseUrl).port);
    await words.close();
    words = await startFakePluginServer({ port, definition: withPlugin('shout') });

    await refreshModule({ teamId, slug: 'words' });

    const row = await getRemoteAdapter({ teamId, adapterType: 'words' });
    expect(JSON.stringify(row?.manifest)).toContain('shout');
    expect(row?.manifest_fetched_at).not.toBeNull();
  });

  it('keeps the name, handbook chapter and icon a row typed by hand carries', async () => {
    const typed = {
      displayName: 'Word tools',
      handbookSection: { title: 'Words', content: 'How to write with the words module.' },
      vocabulary: { icon: { d: 'M0 0h24v24H0z' } },
    };
    await installRemoteAdapterFromManifest({
      teamId,
      manifest: RemoteAdapterManifestInput.parse({
        protocolVersion: 2,
        adapterType: 'words',
        baseUrl: server.baseUrl,
        authStrategy: { kind: 'bearer' },
        supportedTriggers: [],
        runtimeCapabilities: { traversal: { incoming: false, edgeProperties: false }, resources: false },
        methods: [],
        ...typed,
      }),
    });
    const { credentialsId } = await mintRemoteCredential({ teamId, adapterType: 'words', displayName: 'Word tools', secret: FAKE_PLUGIN_TOKEN, use: TEAM });
    await linkRemoteAdapterCredential({ teamId, adapterType: 'words', credentialsId });

    await refreshModule({ teamId, slug: 'words' });

    const row = await getRemoteAdapter({ teamId, adapterType: 'words' });
    expect(row?.manifest).toMatchObject({ ...typed, plugins: { package: '@acme/words' } });
    expect(row?.manifest_fetched_at).not.toBeNull();
  });

  it('refuses a slug the server changed, and leaves the row', async () => {
    await installModuleByAddress({ teamId, userId, server, use: TEAM });
    const before = await getRemoteAdapter({ teamId, adapterType: 'words' });
    const port = Number(new URL(words.baseUrl).port);
    await words.close();
    words = await startFakePluginServer({ port, definition: { ...WORDS_MODULE, name: '@acme/letters' } });

    await expect(refreshModule({ teamId, slug: 'words' })).rejects.toMatchObject({
      problems: [expect.objectContaining({ kind: 'slug-changed' })],
    });
    expect(await getRemoteAdapter({ teamId, adapterType: 'words' })).toEqual(before);
  });

  it('refuses the address of a row typed by hand at plain http, and leaves the row', async () => {
    const baseUrl = 'http://words.example.com/';
    await installRemoteAdapterFromManifest({
      teamId,
      manifest: RemoteAdapterManifestInput.parse({
        protocolVersion: 2,
        adapterType: 'words',
        baseUrl,
        authStrategy: { kind: 'bearer' },
        supportedTriggers: [],
        runtimeCapabilities: { traversal: { incoming: false, edgeProperties: false }, resources: false },
        methods: [],
      }),
    });
    const { credentialsId } = await mintRemoteCredential({ teamId, adapterType: 'words', displayName: 'words', secret: FAKE_PLUGIN_TOKEN, use: TEAM });
    await linkRemoteAdapterCredential({ teamId, adapterType: 'words', credentialsId });
    const before = await getRemoteAdapter({ teamId, adapterType: 'words' });
    expect(before?.manifest_fetched_at).toBeNull();

    await expect(
      refreshModule(
        { teamId, slug: 'words' },
        { env: { NODE_ENV: 'production' }, lookup: async () => [{ address: '93.184.216.34', family: 4 }] },
      ),
    ).rejects.toMatchObject({ failure: { kind: 'address-refused' } });
    expect(await getRemoteAdapter({ teamId, adapterType: 'words' })).toEqual(before);
  });
});

describe('removing a module', () => {
  it('deletes the row and keeps the connection', async () => {
    await installModuleByAddress({ teamId, userId, server, use: TEAM });
    await removeModule({ teamId, slug: 'words' });

    expect(await getRemoteAdapter({ teamId, adapterType: 'words' })).toBeNull();
    const connections = await getAutomationsQb(['external_service_credentials'])
      .selectFrom('external_service_credentials')
      .where('team_id', '=', teamId)
      .select(['id'])
      .execute();
    expect(connections).toHaveLength(1);
  });
});
