// A team's installed plugins reach its catalogs: the editor's snapshot, the
// check of a program, and the run's snapshot, on the current release only.
// The module is installed by its address against the fake words server, so
// the row is what an install stores.

import { randomUUID } from 'node:crypto';

import type { TeamId } from '../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../generated/kysely/core/User';
import type { CatalogAudience } from '../audience';

import { getCoreQb } from '../../../../lib/kysely';
import { cleanupTeam } from '../../../../test/harness/cleanup';
import { FAKE_PLUGIN_TOKEN, startFakePluginServer, type FakePluginServer } from '../../../../scripts/dev/fake_plugin_server';

jest.mock('../../../credentials/credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));
jest.mock('../../../../interfaces/access_route', () => ({
  ...jest.requireActual('../../../../interfaces/access_route'),
  connectionUnseen: async () => false,
}));

import { getRemoteAdapter, upsertRemoteAdapter } from '../../adapters/remote/store';
import { forgetTeamPlugins } from '../../adapters/remote/team_plugins';
import { installModuleByAddress, removeModule } from '../../adapters/remote/by_address';
import { validateMovementForTeam } from '../authoring';
import { movementCatalogSnapshotForTeam, runCatalogSnapshotForTeam } from '../catalog';

const PROGRAM = `import { \`@acme/words\` as words } from plugins
function shorten(go: <manual-[:Invocations]->>) {
  return words.initials("Vireo Robotics")
}
listen to manual-[:Invocations]-> fire shorten
`;

/** A 0.15 pin: 0.15 is the carried release before the current one. */
const CARRIED_015_PIN = '0.15.3';

const audience: CatalogAudience = { for: 'run' };
const RUN: CatalogAudience = { for: 'run' };
const isError = (diagnostic: { severity: string }) => diagnostic.severity === 'error';

let words: FakePluginServer;
let teamId: TeamId;
let otherTeam: TeamId;

async function newTeam(label: string): Promise<TeamId> {
  const id = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id, name: `${label}-${id.slice(0, 8)}` } as any)
    .execute();
  return id;
}

beforeAll(async () => {
  words = await startFakePluginServer();
  teamId = await newTeam('team-plugins');
  otherTeam = await newTeam('team-plugins-other');
  await installModuleByAddress({
    teamId,
    userId: randomUUID() as UserId,
    server: { baseUrl: words.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN },
    use: [{ kind: 'team' }],
  });
});

afterAll(async () => {
  await words.close();
  await cleanupTeam(teamId);
  await cleanupTeam(otherTeam);
});

describe("a team's installed plugins in its catalogs", () => {
  it('the editor snapshot carries the team plugin', async () => {
    const snap = await movementCatalogSnapshotForTeam(teamId, { audience });
    expect(snap.snapshot.plugins['@acme/words/initials']).toMatchObject({ package: '@acme/words', name: 'initials' });
    expect(snap.snapshot.plugins['@acme/words/is_short']).toMatchObject({ pure: true });
  });

  it('the editor snapshot offers no adapter for a plugin module', async () => {
    const snap = await movementCatalogSnapshotForTeam(teamId, { audience });
    expect(snap.snapshot.adapters.words).toBeUndefined();
    expect(snap.remoteConnections?.words).toBeUndefined();
  });

  it('another team does not see it', async () => {
    expect((await movementCatalogSnapshotForTeam(otherTeam, { audience })).snapshot.plugins['@acme/words/initials']).toBeUndefined();
  });

  it('a program importing it validates clean, and errors on another team', async () => {
    expect((await validateMovementForTeam({ teamId, source: PROGRAM, audience })).diagnostics.filter(isError)).toEqual([]);
    expect((await validateMovementForTeam({ teamId: otherTeam, source: PROGRAM, audience })).diagnostics.filter(isError)).not.toEqual([]);
  });

  it('the run snapshot carries it', async () => {
    const run = await runCatalogSnapshotForTeam(teamId, { source: PROGRAM, imports: 'live', audience: RUN });
    expect(run.snapshot.plugins['@acme/words/initials']).toBeDefined();
  });

  it('a 0.15 pin does not see it, and is told why', async () => {
    const snap = await movementCatalogSnapshotForTeam(teamId, { audience, languageVersion: CARRIED_015_PIN });
    expect(snap.snapshot.plugins['@acme/words/initials']).toBeUndefined();
    const v = await validateMovementForTeam({ teamId, source: PROGRAM, audience, languageVersion: CARRIED_015_PIN });
    expect(v.catalogNotes.join('\n')).toContain(
      'Team plugins need the current language release: @acme/words is installed for this team, and this automation is pinned to 0.15.3. Upgrade it to use them.',
    );
  });

  it('a stored package that serves a platform plugin name is left out, and the platform keeps the bare import', async () => {
    const clashing = await newTeam('team-plugins-clash');
    try {
      await installModuleByAddress({
        teamId: clashing,
        userId: randomUUID() as UserId,
        server: { baseUrl: words.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN },
        use: [{ kind: 'team' }],
      });
      const row = await getRemoteAdapter({ teamId: clashing, adapterType: 'words' });
      const stored = row?.manifest as { plugins: { plugins: Array<{ name: string }> } } | undefined;
      if (row === null || stored === undefined) throw new Error('the words module is installed');
      const [first, ...rest] = stored.plugins.plugins;
      // Typed by hand, past the install's check.
      await upsertRemoteAdapter({
        teamId: clashing,
        manifest: { ...stored, adapterType: 'web2', plugins: { ...stored.plugins, package: '@acme/web2', plugins: [{ ...first, name: 'fetch_url' }, ...rest] } },
      });
      forgetTeamPlugins(clashing);
      const bare = 'import { fetchUrl } from plugins\nfunction fetchPage(go: <manual-[:Invocations]->>) {\n  return fetchUrl("https://example.com")\n}\nlisten to manual-[:Invocations]-> fire fetchPage\n';
      const checked = await validateMovementForTeam({ teamId: clashing, source: bare, audience });
      expect(checked.diagnostics.filter(isError)).toEqual([]);
      expect(checked.catalogNotes.join('\n')).toContain(
        `@acme/web2: module "web2" is left out, because its plugin "fetch_url" is already served by Listen-Fire's own plugins; rename it on the server.`,
      );
      const run = await runCatalogSnapshotForTeam(clashing, { source: bare, imports: 'live', audience: RUN });
      expect(run.snapshot.plugins['@acme/web2/fetch_url']).toBeUndefined();
    } finally {
      await cleanupTeam(clashing);
    }
  });

  it('is gone once the module is removed', async () => {
    const other = await newTeam('team-plugins-removed');
    try {
      await installModuleByAddress({
        teamId: other,
        userId: randomUUID() as UserId,
        server: { baseUrl: words.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN },
        use: [{ kind: 'team' }],
      });
      expect((await movementCatalogSnapshotForTeam(other, { audience })).snapshot.plugins['@acme/words/initials']).toBeDefined();
      await removeModule({ teamId: other, slug: 'words' });
      expect((await movementCatalogSnapshotForTeam(other, { audience })).snapshot.plugins['@acme/words/initials']).toBeUndefined();
    } finally {
      await cleanupTeam(other);
    }
  });
});
