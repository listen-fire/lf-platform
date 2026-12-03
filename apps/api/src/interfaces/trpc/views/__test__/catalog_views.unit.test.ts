// The Adapters and Plugins reads: bundled items this deployment could use, and
// the team's own modules beside them. The team's rows are the fake words
// server's own manifest stored as an install stores it; what a deployment can
// use is stood in for, so a hidden built-in is a stated fact.

import type { TeamId } from '../../../../generated/kysely/core/Team';

import { FAKE_PLUGIN_TOKEN, startFakePluginServer, type FakePluginServer } from '../../../../scripts/dev/fake_plugin_server';

const TEAM = 'team-1' as TeamId;
const ctxUser = { id: 'user-1', teamId: TEAM };
const ctxPrincipal = { userId: ctxUser.id, teamId: TEAM, access: 'write' as const, scopes: ['*'], pinnedTeamId: null };

const mockStanding = { admin: false };
jest.mock('../../../../services/access/decide', () => ({
  ...jest.requireActual('../../../../services/access/decide'),
  administered: async (_principal: unknown, teamIds: string[]) => new Set(mockStanding.admin ? teamIds : []),
}));

jest.mock('../../../../services/context', () => ({
  currentContext: () => ({ user: ctxUser, principal: ctxPrincipal }),
}));

const mockRows = jest.fn();
jest.mock('../../../../services/translation_graph/adapters/remote/store', () => ({
  ...jest.requireActual('../../../../services/translation_graph/adapters/remote/store'),
  listRemoteAdapters: (...args: unknown[]) => mockRows(...args),
}));

const mockCredentials = jest.fn();
jest.mock('../../../../services/translation_graph/movement/catalog', () => ({
  ...jest.requireActual('../../../../services/translation_graph/movement/catalog'),
  loadCredentialRows: (...args: unknown[]) => mockCredentials(...args),
}));

// The team's MCP servers live in the database; this team has none.
const mockMcpServers = jest.fn();
jest.mock('../../../../services/translation_graph/adapters/mcp/servers', () => ({
  ...jest.requireActual('../../../../services/translation_graph/adapters/mcp/servers'),
  listMcpServers: (...args: unknown[]) => mockMcpServers(...args),
}));

// Which saved automations use an adapter is read from the database; none do here.
jest.mock('../../../../services/adapter_pages/used_by', () => ({
  ...jest.requireActual('../../../../services/adapter_pages/used_by'),
  automationsUsing: async () => [],
}));

// What this deployment could make work, as a stated fact of each test.
const hidden = { adapters: new Set<string>(), plugins: new Set<string>() };
jest.mock('../../../../services/usable_built_ins', () => ({
  ...jest.requireActual('../../../../services/usable_built_ins'),
  bundledAdapterUsable: (manifest: { adapterType: string }) => !hidden.adapters.has(manifest.adapterType),
  bundledPluginUsable: (key: string) => !hidden.plugins.has(key),
}));

import { installableManifest } from '../../../../services/translation_graph/adapters/remote/by_address';
import { RemoteAdapterManifestFile } from '../../../../services/translation_graph/adapters/remote/manifest';
import { readModuleManifest } from '../../../../services/translation_graph/adapters/remote/read_server';
import type { RemoteAdapterRow } from '../../../../services/translation_graph/adapters/remote/store';
import { forgetTeamPlugins } from '../../../../services/translation_graph/adapters/remote/team_plugins';
import { adaptersRouter } from '../adapters';
import { pluginsRouter } from '../plugins';
import { trpc } from '../../trpc';

const adapters = () => adaptersRouter(trpc.procedure).createCaller({ authorise: async () => {} });
const plugins = () => pluginsRouter(trpc.procedure).createCaller({ authorise: async () => {} });

let server: FakePluginServer;
let wordsRow: RemoteAdapterRow;
let crmRow: RemoteAdapterRow;

function rowOf(manifest: RemoteAdapterManifestFile, updatedAt = new Date(0)): RemoteAdapterRow {
  return {
    id: `row-${manifest.adapterType}` as RemoteAdapterRow['id'],
    team_id: TEAM,
    adapter_type: manifest.adapterType,
    base_url: manifest.baseUrl,
    auth_strategy: manifest.authStrategy,
    credentials_id: null,
    manifest,
    created_at: new Date(0),
    updated_at: updatedAt,
    manifest_fetched_at: new Date(0),
  };
}

beforeAll(async () => {
  server = await startFakePluginServer();
  const read = await readModuleManifest({ baseUrl: server.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN }, { teamId: TEAM });
  if (!read.ok) throw new Error(read.failure.message);
  wordsRow = rowOf(RemoteAdapterManifestFile.parse(installableManifest(read.manifest, { baseUrl: server.baseUrl, authStrategy: { kind: 'bearer' } })));
  crmRow = rowOf(
    RemoteAdapterManifestFile.parse({
      protocolVersion: 2,
      adapterType: 'acme_crm',
      displayName: 'Acme CRM',
      description: 'Deals at Acme.',
      baseUrl: 'https://crm.example.com',
      authStrategy: { kind: 'bearer' },
      supportedTriggers: ['webhook'],
      runtimeCapabilities: { traversal: { incoming: false, edgeProperties: false }, resources: false },
      methods: ['describe', 'resolve', 'readRecord', 'createRecord'],
    }),
  );
});

afterAll(() => server.close());

beforeEach(() => {
  mockStanding.admin = false;
  hidden.adapters.clear();
  hidden.plugins.clear();
  mockRows.mockReset().mockResolvedValue([crmRow, wordsRow]);
  mockCredentials.mockReset().mockResolvedValue([]);
  mockMcpServers.mockReset().mockResolvedValue([]);
  forgetTeamPlugins(TEAM);
});

describe('views.adapters', () => {
  it('lists the bundled adapters and the team module, saying what kind each is', async () => {
    const { items } = await adapters().list();
    expect(items.find((item) => item.slug === 'acme_crm')).toEqual({
      slug: 'acme_crm',
      name: 'Acme CRM',
      description: 'Deals at Acme.',
      kind: 'server',
      reads: true,
      writes: true,
      listensForEvents: true,
      state: 'ready',
    });
    expect(items.find((item) => item.slug === 'attio')).toMatchObject({ kind: 'built-in', state: 'ready' });
  });

  it('hides a bundled adapter this deployment could not make work', async () => {
    hidden.adapters.add('airtable');
    expect((await adapters().list()).items.map((item) => item.slug)).not.toContain('airtable');
  });

  it('leaves out a module that only serves plugins', async () => {
    expect((await adapters().list()).items.map((item) => item.slug)).not.toContain('words');
  });

  it('lists a team module whose manifest no longer parses as invalid, still named', async () => {
    mockRows.mockResolvedValue([{ ...crmRow, manifest: { adapterType: 'acme_crm' } }]);
    expect((await adapters().list()).items.find((item) => item.slug === 'acme_crm')).toMatchObject({ kind: 'server', state: 'invalid', name: 'acme_crm' });
  });

  it('answers null for a hidden built-in, and for a plugin only module', async () => {
    hidden.adapters.add('airtable');
    expect(await adapters().get({ slug: 'airtable' })).toBeNull();
    expect(await adapters().get({ slug: 'words' })).toBeNull();
  });

  it('says whether the caller may manage modules, true only for an admin', async () => {
    expect((await adapters().list()).mayManage).toBe(false);
    mockStanding.admin = true;
    expect((await adapters().list()).mayManage).toBe(true);
  });

  it('gives a team module its connect line, its source and no sign in', async () => {
    const detail = await adapters().get({ slug: 'acme_crm' });
    expect(detail).toMatchObject({
      use: { kind: 'connect', line: 'acme_crm = connect #acme_crm', placeholder: false },
      credentials: null,
      connectRef: null,
      server: { address: 'https://crm.example.com', lastRead: new Date(0).toISOString(), problem: null },
    });
  });

  it('writes a bundled adapter by its package, with the credential it needs, and names the credentials that serve it', async () => {
    mockCredentials.mockResolvedValue([{ id: 'c1', name: 'main_crm', type: 'ATTIO' }]);
    const detail = await adapters().get({ slug: 'attio' });
    expect(detail?.use).toEqual({ kind: 'connect', line: 'attio = connect `@lf/attio` using main_crm', placeholder: false });
    expect(detail?.credentials).toEqual([{ id: 'c1', name: 'main_crm' }]);
    expect(detail?.server).toBeNull();
  });

  it('prints a placeholder line for a module that needs a credential the caller has none of', async () => {
    const detail = await adapters().get({ slug: 'attio' });
    expect(detail?.use).toEqual({ kind: 'connect', line: 'attio = connect `@lf/attio` using <credential>', placeholder: true });
    expect(detail?.credentials).toEqual([]);
  });

  it('names a run host unit as one to listen to, with no connect line', async () => {
    expect((await adapters().get({ slug: 'manual' }))?.use).toEqual({ kind: 'listen' });
  });

  it('says why a team module is invalid', async () => {
    mockRows.mockResolvedValue([{ ...crmRow, manifest: { adapterType: 'acme_crm' } }]);
    const detail = await adapters().get({ slug: 'acme_crm' });
    expect(detail?.state).toBe('invalid');
    expect(detail?.server?.problem).toEqual(expect.any(String));
  });
});

describe('views.plugins', () => {
  it('groups the bundled plugins by package and adds the team package', async () => {
    const { packages } = await plugins().list();
    expect(packages.find((item) => item.package === '@lf/web')).toMatchObject({ origin: 'bundled', slug: null, state: 'ready' });
    expect(packages.find((item) => item.package === '@acme/words')).toMatchObject({
      origin: 'team',
      slug: 'words',
      state: 'ready',
      kind: null,
      reason: null,
      pluginCount: 2,
      pluginNames: ['initials', 'isShort'],
    });
  });

  it('hides a bundled plugin this deployment could not make work, keeping its package while others remain', async () => {
    hidden.plugins.add('@lf/web/linkedin_enrichment');
    const web = (await plugins().list()).packages.find((item) => item.package === '@lf/web');
    expect(web?.pluginNames).not.toContain('linkedinEnrichment');
    expect(web?.pluginCount).toBeGreaterThan(0);
  });

  it('lists a team package this release cannot read as unreadable, with why', async () => {
    const manifest = RemoteAdapterManifestFile.parse(wordsRow.manifest);
    if (manifest.plugins === undefined) throw new Error('the words server declares plugins');
    const [first, ...rest] = manifest.plugins.plugins;
    if (first === undefined) throw new Error('the words server declares a plugin');
    const broken = { ...first, spec: { ...first.spec, argTypes: { name: { kind: 'noSuchKind' } } } };
    mockRows.mockResolvedValue([{ ...wordsRow, manifest: { ...manifest, plugins: { ...manifest.plugins, plugins: [broken, ...rest] } }, updated_at: new Date(1) }]);
    const item = (await plugins().list()).packages.find((candidate) => candidate.package === '@acme/words');
    expect(item).toMatchObject({ origin: 'team', slug: 'words', state: 'unreadable', kind: 'specs-refused', reason: expect.any(String) });
  });

  it('gives a package its import line, its plugins and where it is served', async () => {
    const detail = await plugins().get({ package: '@acme/words' });
    expect(detail?.importLine).toBe('import { `@acme/words` as words } from plugins');
    expect(detail?.plugins.map((plugin) => plugin.call)).toEqual(['words.initials', 'words.isShort']);
    expect(detail?.team).toEqual({ slug: 'words', baseUrl: server.baseUrl, fetchedAt: new Date(0).toISOString(), addedOn: new Date(0).toISOString() });
  });

  it('keeps a skipped team module reachable by its own slug, beside the package that blocked it', async () => {
    const words = RemoteAdapterManifestFile.parse(wordsRow.manifest);
    if (words.plugins === undefined) throw new Error('the words server declares plugins');
    const twin = rowOf(RemoteAdapterManifestFile.parse({ ...words, adapterType: 'words_twin' }));
    const claimsBundled = rowOf(
      RemoteAdapterManifestFile.parse({ ...words, adapterType: 'zz_claims_web', plugins: { ...words.plugins, package: '@lf/web' } }),
    );
    const sameNames = rowOf(
      RemoteAdapterManifestFile.parse({ ...words, adapterType: 'zz_same_names', plugins: { ...words.plugins, package: '@acme/other' } }),
    );
    mockRows.mockResolvedValue([wordsRow, twin, claimsBundled, sameNames]);
    const { packages } = await plugins().list();
    const kindOf = (slug: string) => packages.find((item) => item.slug === slug)?.kind;
    expect(kindOf('words')).toBeNull();
    expect(kindOf('words_twin')).toBe('package-held');
    expect(kindOf('zz_claims_web')).toBe('package-reserved');
    expect(kindOf('zz_same_names')).toBe('name-taken');
    expect(packages.filter((item) => item.package === '@acme/words').map((item) => [item.slug, item.state])).toEqual(
      expect.arrayContaining([
        ['words', 'ready'],
        ['words_twin', 'unreadable'],
      ]),
    );
    expect((await plugins().get({ package: '@acme/words', slug: 'words_twin' }))?.team?.slug).toBe('words_twin');
    expect((await plugins().get({ package: '@acme/words' }))?.team?.slug).toBe('words');
    expect((await plugins().get({ package: '@lf/web', slug: 'zz_claims_web' }))?.team?.slug).toBe('zz_claims_web');
    expect((await plugins().get({ package: '@lf/web' }))?.team).toBeNull();
    expect(await plugins().get({ package: '@acme/words', slug: 'nobody' })).toBeNull();
  });

  it("writes a bundled package's calls as the checker binds them", async () => {
    const detail = await plugins().get({ package: '@lf/web' });
    expect(detail?.plugins.map((plugin) => plugin.call)).toContain('web.fetchUrl');
    expect(detail?.pluginNames).toContain('fetchUrl');
  });

  it('answers null for a package nobody serves', async () => {
    expect(await plugins().get({ package: '@nobody/here' })).toBeNull();
  });

  it('says whether the caller may manage modules, true only for an admin', async () => {
    expect((await plugins().list()).mayManage).toBe(false);
    mockStanding.admin = true;
    expect((await plugins().list()).mayManage).toBe(true);
  });
});
