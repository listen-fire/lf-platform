// A team's installed plugin, called: a run's plugin call reaches the module's
// server through the engine's remote client, a plugin nobody serves fails by
// name, and a pure one answers a listen's filter question, kept for its
// declared maximum age. The modules are installed by address against the fake
// words server, so the rows are what an install stores.

import { randomUUID } from 'node:crypto';

import { NO_BUDGET_LIMIT } from 'movement-engine/public/models';

import type { TeamId } from '../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../generated/kysely/core/User';

import { getCoreQb } from '../../../../lib/kysely';
import { cleanupTeam } from '../../../../test/harness/cleanup';
import { FAKE_CRM_SECRET, fakeCrmManifest, startFakeCrmServer } from '../../../../scripts/dev/fake_crm_adapter';
import { FAKE_PLUGIN_TOKEN, startFakePluginServer, WORDS_MODULE, type FakePluginServer } from '../../../../scripts/dev/fake_plugin_server';

jest.mock('../../../credentials/credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));
jest.mock('../../../../interfaces/access_route', () => ({
  ...jest.requireActual('../../../../interfaces/access_route'),
  connectionUnseen: async () => false,
}));

jest.mock('../../adapters/remote/read_server', () => ({
  ...jest.requireActual('../../adapters/remote/read_server'),
  PURE_PLUGIN_TIMEOUT_MS: 600,
}));

import { AdapterBadRequestError } from 'module-kit';

import { platformHostAnswers, startTeamAnswerFeed } from '../../../inbound/platform_plugin_answers';
import { builtinPluginModule } from '../../adapters/builtin_modules';
import { remoteAdapterFor, resolveAdapter } from '../../adapters/resolve';
import { installModuleByAddress } from '../../adapters/remote/by_address';
import { installRemoteAdapterFromManifest } from '../../adapters/remote/install';
import { getRemoteAdapter, rowToManifest, upsertRemoteAdapter } from '../../adapters/remote/store';
import { forgetTeamPlugins, invokeTeamPlugin, teamPluginSet, TeamPluginFailed } from '../../adapters/remote/team_plugins';
import { saveMovement } from '../provision';
import { runMovementNow } from '../run_now';
import { registerCoreWork } from '../../../work/register';
import { transformInvokerFor } from '../transform_invoker';

const INITIALS = '@acme/words/initials';

/** The dev loop proof's program (`dev:plugin-verify`): the plugin's answer
 *  written to a CRM, so a run's use of it can be seen. */
const WRITES_INITIALS = `
import { \`@acme/words\` as words } from plugins
crm = connect #acme_crm
function push_initials(go: <manual-[:Invocations]->>) {
  write crm-[:Company]-> { Name: words.initials("Vireo Robotics") }
}
listen to manual-[:Invocations]-> fire push_initials
`;
const PRODUCTION = { NODE_ENV: 'production' };
const PRIVATE_LOOKUP = async () => [{ address: '10.0.0.5', family: 4 }];

let fake: FakePluginServer;
let teamId: TeamId;
let stopFeed: () => Promise<void>;
const teams: TeamId[] = [];

async function newTeam(label: string): Promise<TeamId> {
  const id = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id, name: `${label}-${id.slice(0, 8)}` } as any)
    .execute();
  teams.push(id);
  return id;
}

async function installWords(team: TeamId, server: FakePluginServer): Promise<void> {
  await installModuleByAddress({
    teamId: team,
    userId: randomUUID() as UserId,
    server: { baseUrl: server.baseUrl, authStrategy: { kind: 'bearer' }, secret: FAKE_PLUGIN_TOKEN },
    use: [{ kind: 'team' }],
  });
}

function invoke(team: TeamId, plugin: string, config: Record<string, unknown>) {
  return transformInvokerFor(team).invoke({ plugin, config, extractedContext: {}, budget: NO_BUDGET_LIMIT });
}

const invokeInitials = (team: TeamId = teamId) => invoke(team, INITIALS, { name: 'Vireo Robotics' });

beforeAll(async () => {
  fake = await startFakePluginServer();
  teamId = await newTeam('team-plugin-call');
  await installWords(teamId, fake);
  stopFeed = startTeamAnswerFeed();
});

beforeEach(() => fake.calls.splice(0));

afterAll(async () => {
  await stopFeed();
  await fake.close();
  for (const team of teams) await cleanupTeam(team);
});

describe("a team's plugin, called", () => {
  it('a team plugin runs on its server', async () => {
    const out = await invokeInitials();
    expect(out.text).toBe('VR');
    expect(fake.calls).toEqual(['initials']);
  });

  it('a run writes what its team plugin answered', async () => {
    const crm = await startFakeCrmServer({ secret: FAKE_CRM_SECRET });
    try {
      const team = await newTeam('team-plugin-run');
      await installWords(team, fake);
      await installRemoteAdapterFromManifest({ teamId: team, manifest: fakeCrmManifest(crm.baseUrl), secret: FAKE_CRM_SECRET, use: [{ kind: 'team' }] });
      const saved = await saveMovement({ audience: { for: 'run' }, teamId: team, source: WRITES_INITIALS });
      if (!saved.ok || saved.movementId === undefined) throw new Error(`the program saves: ${JSON.stringify(saved)}`);
      registerCoreWork();
      const run = await runMovementNow({ teamId: team, movementId: saved.movementId });
      expect(run).toMatchObject({ ok: true, errors: [] });
      expect(fake.calls).toEqual(['initials']);
      expect(crm.writes.map((write) => write.fields)).toEqual([{ Name: 'VR' }]);
    } finally {
      await crm.close();
    }
  });

  it('a plugin nobody serves fails by name', async () =>
    await expect(invoke(teamId, '@acme/nothing/x', {})).rejects.toThrow(/No plugin `@acme\/nothing\/x` for this team/));

  it('a server that is down fails the call by name', async () => {
    const down = await startFakePluginServer();
    const team = await newTeam('team-plugin-down');
    await installWords(team, down);
    await down.close();
    await expect(invokeInitials(team)).rejects.toThrow(/Plugin `@acme\/words\/initials` \(served by http:\/\/127\.0\.0\.1:\d+\/\) failed/);
  });

  it('a run call a server refuses reads as before, naming the plugin and its server', async () => {
    const refusing = await startFakePluginServer({
      definition: {
        ...WORDS_MODULE,
        create: (ctx) => ({
          ...WORDS_MODULE.create(ctx),
          invokePlugin: async () => {
            throw new AdapterBadRequestError('no such name');
          },
        }),
      },
    });
    try {
      const team = await newTeam('team-plugin-refusing');
      await installWords(team, refusing);
      await expect(invokeInitials(team)).rejects.toThrow(
        /^Plugin `@acme\/words\/initials` \(served by http:\/\/127\.0\.0\.1:\d+\/\) failed: Remote adapter error for method "invokePlugin": bad_request/,
      );
    } finally {
      await refusing.close();
    }
  });

  it('a row read from its server is address checked at every call', async () => {
    const team = await newTeam('team-plugin-address');
    await installWords(team, fake);
    const row = await getRemoteAdapter({ teamId: team, adapterType: 'words' });
    if (row === null || row.manifest_fetched_at === null) throw new Error('the words module is installed by its address');
    const owner = (await teamPluginSet(team)).owners.get(INITIALS);
    if (owner === undefined) throw new Error('the words module serves initials');
    const call = { teamId: team, key: INITIALS, owner, config: { name: 'Vireo Robotics' }, extractedContext: {}, timeoutMs: 10_000 };

    // The address it was installed at still passes, and is called.
    await expect(invokeTeamPlugin(call)).resolves.toMatchObject({ text: 'VR' });
    // The same row's server now at a public looking name that resolves privately.
    await upsertRemoteAdapter({
      teamId: team,
      manifest: { ...rowToManifest(row), baseUrl: 'https://words.example.com/' },
      fetchedAt: row.manifest_fetched_at,
    });
    fake.calls.splice(0);
    const refused = invokeTeamPlugin(call, { env: PRODUCTION, lookup: PRIVATE_LOOKUP });
    await expect(refused).rejects.toBeInstanceOf(TeamPluginFailed);
    await expect(refused).rejects.toThrow(/not a public address/);
    await expect(remoteAdapterFor({ slug: 'words', teamId: team }, { env: PRODUCTION, lookup: PRIVATE_LOOKUP })).rejects.toThrow(
      /Module server URL "https:\/\/words\.example\.com\/": words\.example\.com resolves to 10\.0\.0\.5, which is not a public address/,
    );
    expect(fake.calls).toEqual([]);
  });

  it('a row typed by hand at plain http still runs', async () => {
    const crm = await startFakeCrmServer({ secret: FAKE_CRM_SECRET });
    try {
      const team = await newTeam('team-plugin-typed');
      await installRemoteAdapterFromManifest({ teamId: team, manifest: fakeCrmManifest(crm.baseUrl), secret: FAKE_CRM_SECRET, use: [{ kind: 'team' }] });
      const row = await getRemoteAdapter({ teamId: team, adapterType: 'acme_crm' });
      expect(row?.manifest_fetched_at).toBeNull();

      // Not address checked, even where an address check refuses plain http.
      const typed = await remoteAdapterFor({ slug: 'acme_crm', teamId: team }, { env: PRODUCTION, lookup: PRIVATE_LOOKUP });
      await expect(typed.listEntryPoints()).resolves.toEqual(expect.any(Array));
      const resolved = await resolveAdapter({ adapterType: 'acme_crm', teamId: team });
      await expect(resolved.listEntryPoints()).resolves.toEqual(expect.any(Array));

      // The same row, read from its server, is.
      if (row === null) throw new Error('the CRM is installed');
      await upsertRemoteAdapter({ teamId: team, manifest: rowToManifest(row), fetchedAt: new Date() });
      await expect(remoteAdapterFor({ slug: 'acme_crm', teamId: team }, { env: PRODUCTION, lookup: PRIVATE_LOOKUP })).rejects.toThrow(/must be https/);
    } finally {
      await crm.close();
    }
  });

  it('a bare name served by a bundled package and a team package resolves to the bundled one', async () => {
    const team = await newTeam('team-plugin-bare');
    await installWords(team, fake);
    const row = await getRemoteAdapter({ teamId: team, adapterType: 'words' });
    const stored = row?.manifest as { plugins: { plugins: Array<{ name: string }> } } | undefined;
    if (row === null || stored === undefined) throw new Error('the words module is installed');
    const [first, ...rest] = stored.plugins.plugins;
    // Typed by hand, past the install's check that refuses the name.
    await upsertRemoteAdapter({
      teamId: team,
      manifest: { ...stored, adapterType: 'web2', plugins: { ...stored.plugins, package: '@acme/web2', plugins: [{ ...first, name: 'fetch_url' }, ...rest] } },
    });
    forgetTeamPlugins(team);
    expect(builtinPluginModule('fetch_url', { teamId: team })).toBeDefined();

    // No url: the bundled plugin answers nothing without going anywhere.
    await expect(invoke(team, 'fetch_url', {})).resolves.toEqual({});
    expect(fake.calls).toEqual([]);
  });

  it('a pure team plugin answers a listen filter question, kept for its max age', async () => {
    const answers = await platformHostAnswers(teamId, [{ plugin: '@acme/words/is_short', args: ['Ada'] }]);
    expect(answers[0]).toMatchObject({ value: true });
    await platformHostAnswers(teamId, [{ plugin: '@acme/words/is_short', args: ['Ada'] }]);
    expect(fake.calls.filter((c) => c === 'is-short')).toHaveLength(1);
  });

  it('a pure team plugin whose server is down leaves the question unreachable, not refused', async () => {
    const down = await startFakePluginServer();
    const team = await newTeam('team-plugin-pure-down');
    await installWords(team, down);
    await down.close();
    const answers = await platformHostAnswers(team, [{ plugin: '@acme/words/is_short', args: ['Ada'] }]);
    expect(answers[0]).toMatchObject({ unreachable: expect.stringMatching(/Plugin `@acme\/words\/is_short` \(served by http:\/\/127\.0\.0\.1:\d+\/\) failed/) });
  });

  describe("a pure team plugin's server, asked a listen filter question", () => {
    const IS_SHORT = '@acme/words/is_short';
    type Behaviour = () => Promise<Record<string, unknown>>;

    async function askServerThat(behaviour: Behaviour) {
      const server = await startFakePluginServer({
        definition: { ...WORDS_MODULE, create: (ctx) => ({ ...WORDS_MODULE.create(ctx), invokePlugin: behaviour }) },
      });
      try {
        const team = await newTeam('team-plugin-pure-behaviour');
        await installWords(team, server);
        return await platformHostAnswers(team, [{ plugin: IS_SHORT, args: ['Ada'] }]);
      } finally {
        await server.close();
      }
    }

    it('a bad_request is refused by name, as a bundled module would be', async () => {
      const answers = askServerThat(async () => {
        throw new AdapterBadRequestError('no such text');
      });
      await expect(answers).rejects.toMatchObject({
        name: 'HostFunctionRefused',
        message: expect.stringMatching(/Plugin `@acme\/words\/is_short` \(served by http:\/\/127\.0\.0\.1:\d+\/\) failed.*bad_request/),
      });
    });

    it('an answer of the wrong shape is refused by name', async () => {
      const answers = askServerThat(async () => ({ text: 12 }));
      await expect(answers).rejects.toMatchObject({ name: 'HostFunctionRefused', message: expect.stringMatching(/unexpected shape/) });
    });

    it('a server that does not answer within the timeout is unreachable, not refused', async () => {
      const answers = await askServerThat(() => new Promise((resolve) => setTimeout(() => resolve({ data: { value: true } }), 3000)));
      expect(answers[0]).toMatchObject({ unreachable: expect.stringMatching(/didn't answer within 0\.6 seconds/) });
    });
  });
});
