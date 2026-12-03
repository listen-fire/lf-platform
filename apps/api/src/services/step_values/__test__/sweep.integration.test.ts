// The hourly sweep deletes step values past the run's days, and a listener's
// runs' values once the team keeps none. A run's days are the team's, cut to 7
// for a run that succeeded. A run an author started to test keeps its values
// for its days whatever the setting. The runs' steps stay exactly as they were.

import { randomUUID } from 'node:crypto';

import type { TeamId } from '../../../generated/kysely/core/Team';
import type { TriggerRunId } from '../../../generated/kysely/automations/TriggerRun';
import type { RunStepValuesValuesKey } from '../../../generated/kysely/automations/RunStepValues';
import { getAutomationsQb } from '../../../lib/kysely';
import { cleanupTeam } from '../../../test/harness/cleanup';
import { writeStepValues } from '../setting';
import { sweepStepValues } from '../sweep';

const NOW = new Date('2026-12-01T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const teams: TeamId[] = [];

async function team(setting: { keep: boolean; days: 7 | 30 | 90 } | null): Promise<TeamId> {
  const teamId = randomUUID() as TeamId;
  teams.push(teamId);
  if (setting !== null) await writeStepValues(teamId, { ...setting, changedBy: null });
  return teamId;
}

/** A run with one segment's values, recorded `age` ms before NOW. */
async function keptValues(
  teamId: TeamId,
  input: { age: number; reason: 'team_setting' | 'author_test'; status?: 'success' | 'failed' | 'partial' | 'parked' | 'running'; completedAge?: number },
): Promise<string> {
  const runId = randomUUID() as TriggerRunId;
  await getAutomationsQb(['trigger_run'])
    .insertInto('trigger_run')
    .values({
      id: runId,
      team_id: teamId,
      trigger_id: 'trigger:sweep',
      trigger_type: 'webhook',
      status: input.status ?? 'success',
      trace_level: 'values',
      recording_reason: input.reason,
      completed_at: input.completedAge === undefined ? null : new Date(NOW.getTime() - input.completedAge),
      steps: JSON.stringify([{ valuesKey: 'k', diagnostics: { trace: [{ kind: 'statement' }] } }]),
    })
    .execute();
  await getAutomationsQb(['run_step_values'])
    .insertInto('run_step_values')
    .values({
      team_id: teamId,
      run_id: runId,
      values_key: randomUUID() as RunStepValuesValuesKey,
      values: JSON.stringify([null]),
      recorded_at: new Date(NOW.getTime() - input.age),
    })
    .execute();
  return runId;
}

async function remaining(runIds: string[]): Promise<string[]> {
  const rows = await getAutomationsQb(['run_step_values'])
    .selectFrom('run_step_values')
    .where('run_id', 'in', runIds as TriggerRunId[])
    .select('run_id')
    .execute();
  return rows.map((row) => row.run_id);
}

async function stepsOf(runIds: string[]): Promise<unknown[]> {
  const rows = await getAutomationsQb(['trigger_run'])
    .selectFrom('trigger_run')
    .where('id', 'in', runIds as TriggerRunId[])
    .orderBy('id')
    .select('steps')
    .execute();
  return rows.map((row) => row.steps);
}

afterEach(async () => {
  for (const teamId of teams.splice(0)) await cleanupTeam(teamId);
});

describe('sweepStepValues', () => {
  it("deletes values past the team's days, and a listener's runs' values on a team that keeps none", async () => {
    const keepsSeven = await team({ keep: true, days: 7 });
    const off = await team({ keep: false, days: 30 });
    const noSetting = await team(null);

    const eightDaysOld = await keptValues(keepsSeven, { age: 8 * DAY, reason: 'team_setting' });
    const oneDayOld = await keptValues(keepsSeven, { age: 1 * DAY, reason: 'team_setting' });
    const offListener = await keptValues(off, { age: 60 * 60 * 1000, reason: 'team_setting' });
    const noSettingListener = await keptValues(noSetting, { age: 60 * 60 * 1000, reason: 'team_setting' });
    // An author's test keeps its values for the team's days, setting off or not.
    const offTest = await keptValues(off, { age: 60 * 60 * 1000, reason: 'author_test' });
    const offOldTest = await keptValues(off, { age: 31 * DAY, reason: 'author_test', status: 'failed' });
    const noSettingTest = await keptValues(noSetting, { age: 29 * DAY, reason: 'author_test', status: 'failed' });

    const all = [eightDaysOld, oneDayOld, offListener, noSettingListener, offTest, offOldTest, noSettingTest];
    const stepsBefore = await stepsOf(all);

    const { deleted } = await sweepStepValues({ now: NOW, batch: 2 });

    expect((await remaining(all)).sort()).toEqual([oneDayOld, offTest, noSettingTest].sort());
    expect(deleted).toBeGreaterThanOrEqual(4);
    expect(await stepsOf(all)).toEqual(stepsBefore);
  });

  it("keeps a succeeded run's values 7 days, and a failed or unsettled run's for the team's days", async () => {
    const keepsThirty = await team({ keep: true, days: 30 });
    const eightDays = 8 * DAY;

    const succeeded = await keptValues(keepsThirty, { age: eightDays, reason: 'team_setting', status: 'success' });
    const succeededRecently = await keptValues(keepsThirty, { age: 6 * DAY, reason: 'team_setting', status: 'success' });
    const failed = await keptValues(keepsThirty, { age: eightDays, reason: 'team_setting', status: 'failed' });
    const failedLongAgo = await keptValues(keepsThirty, { age: 31 * DAY, reason: 'team_setting', status: 'failed' });
    // Parked (waiting, or paused at a limit) and running runs have not failed,
    // nor succeeded: they keep the team's days until they settle.
    const parked = await keptValues(keepsThirty, { age: eightDays, reason: 'team_setting', status: 'parked' });
    const running = await keptValues(keepsThirty, { age: eightDays, reason: 'team_setting', status: 'running' });
    // A partial run has not succeeded: it keeps the team's days.
    const partial = await keptValues(keepsThirty, { age: eightDays, reason: 'team_setting', status: 'partial' });
    // An author's test that succeeded is cut to 7 days too.
    const succeededTest = await keptValues(keepsThirty, { age: eightDays, reason: 'author_test', status: 'success' });

    const all = [succeeded, succeededRecently, failed, failedLongAgo, parked, running, partial, succeededTest];
    await sweepStepValues({ now: NOW });

    expect((await remaining(all)).sort()).toEqual([succeededRecently, failed, parked, running, partial].sort());
  });

  it("counts a succeeded run's 7 days from when it succeeded, not from when its values were recorded", async () => {
    const keepsThirty = await team({ keep: true, days: 30 });
    // Parked 10 days ago, resumed and succeeded today.
    const parkedThenSucceeded = await keptValues(keepsThirty, { age: 10 * DAY, completedAge: 0, reason: 'team_setting', status: 'success' });
    // Succeeded 8 days ago: its 7 days are up.
    const succeededLongAgo = await keptValues(keepsThirty, { age: 10 * DAY, completedAge: 8 * DAY, reason: 'team_setting', status: 'success' });

    await sweepStepValues({ now: NOW });

    expect(await remaining([parkedThenSucceeded, succeededLongAgo])).toEqual([parkedThenSucceeded]);
  });
});
