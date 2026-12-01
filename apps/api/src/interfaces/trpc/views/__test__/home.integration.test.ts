// Home against a REAL database: the four numbers, the failed runs and each
// automation's bars come from the runs the team's listens started, and only for
// the automations the caller may read.

import { randomUUID } from 'node:crypto';

import type { TeamId } from '../../../../generated/kysely/core/Team';

import { getCoreQb } from '../../../../lib/kysely';
import { Context } from '../../../../services/context';
import { userPrincipal } from '../../../../services/principal';
import { StatementStore } from '../../../../services/access/statement';
import { stateTeamDefaults } from '../../../../test/harness/access';
import { cleanupTeam } from '../../../../test/harness/cleanup';
import { makeListen, makeMovement, makeRun, makeTeam, stepOf } from '../../../../services/interaction/__test__/run_history_fixtures';
import { trpc } from '../../trpc';
import { homeRouter } from '../home';

type Actor = { userId: string; teamId: TeamId; access: 'read' | 'write' | 'admin' };

async function makeUser(teamId: TeamId, access: Actor['access']): Promise<Actor> {
  const userId = randomUUID();
  await getCoreQb(['user'])
    .insertInto('user')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: userId, default_team_id: teamId, username: `home-${userId.slice(0, 8)}`, granted_access_at: new Date() } as any)
    .execute();
  await getCoreQb(['team_membership'])
    .insertInto('team_membership')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: randomUUID(), user_id: userId, team_id: teamId, access } as any)
    .execute();
  return { userId, teamId, access };
}

function dashboardFor(actor: Actor) {
  const ctx = new Context();
  ctx.bindPrincipal(userPrincipal(actor));
  return ctx.runAsync(() => homeRouter(trpc.procedure).createCaller({ authorise: async () => {} }).getDashboard());
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

describe('Home dashboard', () => {
  let teamId: TeamId;

  beforeEach(async () => {
    teamId = await makeTeam();
  });
  afterEach(async () => {
    await getCoreQb(['team_membership']).deleteFrom('team_membership').where('team_id', '=', teamId).execute();
    await cleanupTeam(teamId);
  });

  it('a team with nothing made is empty, with zeros', async () => {
    const admin = await makeUser(teamId, 'admin');
    expect(await dashboardFor(admin)).toEqual({
      kind: 'empty',
      numbers: { listening: 0, eventsToday: 0, runsToday: 0, failedToday: 0 },
      failed: [],
      failedMore: 0,
      automations: [],
    });
  });

  async function triage() {
    const movement = await makeMovement(teamId, 'triage');
    await stateTeamDefaults({ thing: 'automation', id: movement }, teamId);
    const listen = await makeListen(teamId, movement, 'gmail');
    const d1 = randomUUID();
    await makeRun(teamId, {
      triggerId: listen,
      status: 'failed',
      startedAt: minutesAgo(20),
      failedAt: minutesAgo(19),
      failureReason: 'Affinity refused a write',
      deliveryId: d1,
      steps: [stepOf([{ adapterType: 'affinity', recordType: 'Person' }])],
      payload: { adapterType: 'gmail', arrival: { edge: 'Messages', landing: { fields: { From: 'sam@x.com' } } } },
    });
    await makeRun(teamId, { triggerId: listen, status: 'success', startedAt: minutesAgo(10), completedAt: minutesAgo(9), deliveryId: d1 });
    await makeRun(teamId, { triggerId: listen, status: 'success', startedAt: minutesAgo(5), completedAt: minutesAgo(4), deliveryId: randomUUID() });
    return movement;
  }

  it('counts the last day, shows the failed run, and buckets the hour', async () => {
    const movement = await triage();
    const admin = await makeUser(teamId, 'admin');
    const dashboard = await dashboardFor(admin);
    expect(dashboard.kind).toBe('live');
    expect(dashboard.numbers).toEqual({ listening: 1, eventsToday: 2, runsToday: 3, failedToday: 1 });
    expect(dashboard.failed).toEqual([
      expect.objectContaining({ automationId: movement, automationName: 'triage', failureReason: 'Affinity refused a write', writesLanded: 1, rerunnable: true }),
    ]);
    expect(dashboard.failedMore).toBe(0);
    expect(dashboard.automations).toEqual([
      expect.objectContaining({ id: movement, name: 'triage', listeners: [{ kind: 'gmail', address: null, configKey: null }], lastRunFailed: false }),
    ]);
    expect(dashboard.automations[0]!.hours).toHaveLength(24);
    expect(dashboard.automations[0]!.hours[23]).toEqual({ total: 3, failed: 1 });
  });

  it('a viewer who may not read the automation sees zeros and an empty list', async () => {
    const movement = await triage();
    const owner = await makeUser(teamId, 'write');
    const viewer = await makeUser(teamId, 'read');
    for (const verb of ['read', 'write'] as const) {
      await StatementStore.replaceGrants({ thing: 'automation', id: movement }, { teamId, verb, grantees: [{ kind: 'user', userId: owner.userId }] });
    }
    expect(await dashboardFor(viewer)).toEqual({
      kind: 'live',
      numbers: { listening: 0, eventsToday: 0, runsToday: 0, failedToday: 0 },
      failed: [],
      failedMore: 0,
      automations: [],
    });
    expect((await dashboardFor(owner)).numbers.runsToday).toBe(3);
  });
});
