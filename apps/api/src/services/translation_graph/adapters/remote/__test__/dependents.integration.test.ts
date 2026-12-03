// Which saved automations a refresh or a removal would break, against a real
// database and the fake words server: the automation is saved the way a person
// saves it, and the module changed only as a proposed manifest.

import { randomUUID } from 'node:crypto';

import type { PluginModuleDefinition } from 'module-kit';

import type { TeamId } from '../../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../../generated/kysely/core/User';

import { getCoreQb } from '../../../../../lib/kysely';
import { cleanupTeam } from '../../../../../test/harness/cleanup';
import { FAKE_PLUGIN_TOKEN, WORDS_MODULE, startFakePluginServer, type FakePluginServer } from '../../../../../scripts/dev/fake_plugin_server';

jest.mock('../../../../credentials/credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));
jest.mock('../../../../../interfaces/access_route', () => ({
  ...jest.requireActual('../../../../../interfaces/access_route'),
  connectionUnseen: async () => false,
}));

// Who may read which automation is the access layer's; this test states it.
const readable = new Set<string>();
jest.mock('../../../../access/decide', () => ({
  ...jest.requireActual('../../../../access/decide'),
  readableIds: async () => readable,
}));

import type { CatalogAudience } from '../../../movement/audience';
import { saveMovement } from '../../../movement/provision';
import { dependentAutomations } from '../dependents';
import { installModuleByAddress, installableManifest, previewRefresh, previewRemoval } from '../by_address';
import { readModuleManifest } from '../read_server';
import { RemoteAdapterManifestFile } from '../manifest';
import { getRemoteAdapter, parseStoredManifest } from '../store';

const TEAM = [{ kind: 'team' as const }];
const TAGS_COMPANIES = `
import { \`@acme/words\` as words } from plugins
function tag(go: <manual-[:Invocations]->>) {
  words.initials("Vireo Robotics")
}
listen to manual-[:Invocations]-> fire tag
`;

let teamId: TeamId;
let words: FakePluginServer;
let storedWords: RemoteAdapterManifestFile;
let movementId: string;
const everyone: CatalogAudience = { for: 'run' };

function withoutPlugin(definition: PluginModuleDefinition, name: string): PluginModuleDefinition {
  return { ...definition, plugins: definition.plugins.filter((plugin) => plugin.signature.name !== name) };
}

async function proposedWithout(name: string): Promise<RemoteAdapterManifestFile> {
  const fake = await startFakePluginServer({ definition: withoutPlugin(WORDS_MODULE, name) });
  try {
    const read = await readModuleManifest({ baseUrl: fake.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN }, { teamId });
    if (!read.ok) throw new Error(`the fake server reads: ${read.failure.message}`);
    return { ...installableManifest(read.manifest, { baseUrl: storedWords.baseUrl, authStrategy: storedWords.authStrategy }), protocolVersion: read.manifest.protocolVersion };
  } finally {
    await fake.close();
  }
}

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: teamId, name: `dependents-${teamId.slice(0, 8)}` } as any)
    .execute();
  words = await startFakePluginServer();
  await installModuleByAddress({
    teamId,
    userId: randomUUID() as UserId,
    server: { baseUrl: words.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN },
    use: TEAM,
  });
  const row = await getRemoteAdapter({ teamId, adapterType: 'words' });
  const stored = row === null ? undefined : parseStoredManifest(row);
  if (stored === undefined || !stored.ok) throw new Error('the words module is stored');
  storedWords = stored.manifest;
  const saved = await saveMovement({ audience: everyone, teamId, source: TAGS_COMPANIES, name: 'tags companies' });
  if (!saved.ok || saved.movementId === undefined) throw new Error(`the automation saves: ${JSON.stringify(saved)}`);
  movementId = saved.movementId;
});

beforeEach(() => {
  readable.clear();
});

afterAll(async () => {
  await words.close();
  await cleanupTeam(teamId);
});

const dependents = (proposed: RemoteAdapterManifestFile | null, audience: CatalogAudience = everyone) =>
  dependentAutomations({ teamId, slug: 'words', proposed, audience });

describe('the automations a module change would break', () => {
  it('a refresh that drops a plugin lists the automation that calls it', async () => {
    const d = await dependents(await proposedWithout('initials'));
    expect(d.breaking.map((b) => b.name)).toEqual(['tags companies']);
    expect(d.breaking[0]?.errors.join(' ')).toMatch(/initials/);
    expect(d.checked).toBe(1);
  });

  it('a removal lists it too', async () => expect((await dependents(null)).breaking).toHaveLength(1));

  it('an unchanged manifest breaks nothing', async () => {
    const d = await dependents(storedWords);
    expect(d).toEqual({ breaking: [], hiddenBreaking: 0, unverified: [], hiddenUnverified: 0, checked: 1 });
  });

  it('a plugin the automation does not call may go', async () =>
    expect((await dependents(await proposedWithout('is-short'))).breaking).toEqual([]));

  it('an automation the caller may not read is counted, not named', async () => {
    const caller = { for: { userId: randomUUID() as UserId, teamId, access: 'admin' as const, scopes: ['*'], pinnedTeamId: null } };
    const d = await dependents(null, caller);
    expect(d).toEqual({ breaking: [], hiddenBreaking: 1, unverified: [], hiddenUnverified: 0, checked: 1 });
    readable.add(movementId);
    expect((await dependents(null, caller)).breaking.map((b) => b.name)).toEqual(['tags companies']);
  });
});

describe('an automation that imports a plugin by its bare name', () => {
  const BARE = `
import { initials } from plugins
function tag(go: <manual-[:Invocations]->>) {
  initials("Vireo Robotics")
}
listen to manual-[:Invocations]-> fire tag
`;
  let bareTeam: TeamId;

  beforeAll(async () => {
    bareTeam = randomUUID() as TeamId;
    await getCoreQb(['team'])
      .insertInto('team')
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .values({ id: bareTeam, name: `dependents-bare-${bareTeam.slice(0, 8)}` } as any)
      .execute();
    await installModuleByAddress({
      teamId: bareTeam,
      userId: randomUUID() as UserId,
      server: { baseUrl: words.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN },
      use: TEAM,
    });
    const saved = await saveMovement({ audience: everyone, teamId: bareTeam, source: BARE, name: 'initials by bare name' });
    if (!saved.ok) throw new Error(`the automation saves: ${JSON.stringify(saved)}`);
  });

  afterAll(async () => {
    await cleanupTeam(bareTeam);
  });

  it('a removal preview names it', async () => {
    const preview = await previewRemoval({ teamId: bareTeam, slug: 'words', audience: everyone });
    expect(preview.dependents).toMatchObject({ checked: 1, hiddenBreaking: 0 });
    expect(preview.dependents.breaking.map((b) => b.name)).toEqual(['initials by bare name']);
  });

  it('a refresh that drops the plugin names it, and one that keeps it does not', async () => {
    const drops = await dependentAutomations({ teamId: bareTeam, slug: 'words', proposed: await proposedWithout('initials'), audience: everyone });
    expect(drops.breaking.map((b) => b.name)).toEqual(['initials by bare name']);
    const keeps = await dependentAutomations({ teamId: bareTeam, slug: 'words', proposed: await proposedWithout('is-short'), audience: everyone });
    expect(keeps).toMatchObject({ breaking: [], checked: 1 });
  });
});

describe('the previews carry them', () => {
  it('a removal preview answers the dependents', async () => {
    const preview = await previewRemoval({ teamId, slug: 'words', audience: everyone });
    expect(preview.dependents).toMatchObject({ checked: 1, hiddenBreaking: 0 });
    expect(preview.dependents.breaking.map((b) => b.name)).toEqual(['tags companies']);
  });

  it('a refresh preview of an unchanged server breaks nothing', async () => {
    const preview = await previewRefresh({ teamId, slug: 'words', audience: everyone });
    expect(preview).toMatchObject({ ok: true, dependents: { breaking: [], checked: 1 } });
  });
});
