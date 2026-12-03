// The hourly sweep that keeps the step-values setting true. It deletes the
// values a run kept once they are older than the run's days, and the values of
// every run a listener fired once the team keeps none, so turning values off
// deletes what was kept within the hour. A run's days are the team's, cut to 7
// for a run that succeeded (`valueDaysOf`); any other run (failed, partial, or
// not settled: running, parked, paused at a limit) keeps the team's. The 7 days
// of a succeeded run count from when it succeeded if that is later than the
// values' recording, so a run that parked for a week keeps its early segments'
// values after it succeeds. A run an
// author started to test keeps its values for its days whatever the setting
// (Henry, 2026-12-01). The runs' places stay: only `run_step_values` rows go.

import { sql } from 'kysely';
import { DEFAULT_STEP_VALUE_DAYS, SUCCEEDED_RUN_VALUE_DAYS } from 'platform-constants/step_values';

import { getAutomationsQb } from '../../lib/kysely';
import type { WorkHandler } from '../work/kinds';
import { registerWorkHandler } from '../work/drain';

const BATCH = 5_000;

export async function sweepStepValues(input: { now: Date; batch?: number }): Promise<{ deleted: number }> {
  const batch = input.batch ?? BATCH;
  let deleted = 0;
  for (;;) {
    // Batched by ctid so one sweep never holds a lock over a team's whole history.
    // `least` mirrors `valueDaysOf`: a succeeded run's cut only ever shortens.
    const result = await sql`
      DELETE FROM automations.run_step_values
      WHERE ctid IN (
        SELECT v.ctid
        FROM automations.run_step_values v
        JOIN automations.trigger_run r ON r.id = v.run_id
        LEFT JOIN automations.team_step_values s ON s.team_id = v.team_id
        WHERE CASE WHEN r.status = 'success' THEN greatest(v.recorded_at, coalesce(r.completed_at, v.recorded_at)) ELSE v.recorded_at END
                < ${input.now}::timestamptz - make_interval(days => CASE
                WHEN r.status = 'success' THEN least(${SUCCEEDED_RUN_VALUE_DAYS}::integer, coalesce(s.days, ${DEFAULT_STEP_VALUE_DAYS}::integer))
                ELSE coalesce(s.days, ${DEFAULT_STEP_VALUE_DAYS}::integer)
              END)
           OR (r.recording_reason IS DISTINCT FROM 'author_test' AND coalesce(s.keep, false) = false)
        LIMIT ${batch}
      )`.execute(getAutomationsQb(['run_step_values']));
    const count = Number(result.numAffectedRows ?? 0n);
    deleted += count;
    if (count < batch) return { deleted };
  }
}

export const stepValuesSweepHandler: WorkHandler = {
  async run() {
    await sweepStepValues({ now: new Date() });
  },
};

export function registerStepValuesSweepWork(): void {
  registerWorkHandler('step_values_sweep', stepValuesSweepHandler);
}
