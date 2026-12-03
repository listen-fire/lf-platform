// Whether a team's runs keep what each step saw, and for how long: a per-team
// setting in `automations.team_step_values`, changed from the team's settings
// page by a team admin. No row means off: Henry ruled step values off by
// default for every team, so a run keeps where each step ran and nothing from
// the event or a connected system. Runs an author starts to test keep their
// values either way. The hourly sweep (`sweep.ts`) deletes kept values past
// `days` (7 days for a run that succeeded), and a listener's runs' values once
// the team turns values off.

import type { Recording } from 'engine-contracts';
import { DEFAULT_STEP_VALUE_DAYS, STEP_VALUE_BYTES, isStepValueDays, type StepValueDays } from 'platform-constants/step_values';

import { getAutomationsQb } from '../../lib/kysely';

export { STEP_VALUE_DAYS, type StepValueDays } from 'platform-constants/step_values';

export interface StepValuesSetting {
  keep: boolean;
  days: StepValueDays;
  /** When an admin last changed it; null when nobody ever did. */
  changedAt: Date | null;
  /** The admin who last changed it; null when nobody ever did. */
  changedBy: string | null;
}

export async function readStepValues(teamId: string): Promise<StepValuesSetting> {
  const row = await getAutomationsQb(['team_step_values'])
    .selectFrom('team_step_values')
    .where('team_id', '=', teamId)
    .select(['keep', 'days', 'changed_at', 'changed_by'])
    .executeTakeFirst();
  if (row === undefined) return { keep: false, days: DEFAULT_STEP_VALUE_DAYS, changedAt: null, changedBy: null };
  // The table's check admits only these; a row outside them is a broken invariant.
  if (!isStepValueDays(row.days)) throw new Error(`team_step_values.days is ${row.days}, not one of 7, 30 or 90`);
  return { keep: row.keep, days: row.days, changedAt: row.changed_at, changedBy: row.changed_by };
}

/** Store the team's setting. Only a change writes, so the audit trail holds one
 *  entry per change rather than one per click. */
export async function writeStepValues(
  teamId: string,
  change: { keep: boolean; days: StepValueDays; changedBy: string | null },
): Promise<void> {
  const current = await readStepValues(teamId);
  if (current.changedAt !== null && current.keep === change.keep && current.days === change.days) return;
  const changedAt = new Date();
  await getAutomationsQb(['team_step_values'])
    .insertInto('team_step_values')
    .values({ team_id: teamId, keep: change.keep, days: change.days, changed_at: changedAt, changed_by: change.changedBy })
    .onConflict((oc) =>
      oc.column('team_id').doUpdateSet({ keep: change.keep, days: change.days, changed_at: changedAt, changed_by: change.changedBy }),
    )
    .execute();
}

/** How much a run's trace records, fixed when the run starts
 *  (`trigger_run.trace_level`). */
export type TraceLevel = 'values' | 'places' | 'none';
export const TRACE_LEVELS: readonly TraceLevel[] = ['values', 'places', 'none'];

/** Which rule chose a run's level (`trigger_run.recording_reason`). */
export type RecordingReason = 'team_setting' | 'author_test';
export const RECORDING_REASONS: readonly RecordingReason[] = ['team_setting', 'author_test'];

export interface RunRecording {
  level: TraceLevel;
  reason: RecordingReason;
}

/**
 * The level a run records at, chosen once as it starts. A run an author starts
 * to test (Run now, MCP `runAutomation`, a dry run) keeps its values whatever
 * the team's setting says (Henry, 2026-12-01: an agent checks its automation
 * through `inspectRun`, which must show what the AI extracted). A run a
 * listener fired follows the setting. This release's engine never records
 * below `places`, so a team that keeps no values still steps through every
 * line; a carried version's engine takes no option, so its run is `none` and
 * the platform strips what that engine traced.
 */
export function runRecordingFor(input: {
  setting: Pick<StepValuesSetting, 'keep'>;
  authorTest: boolean;
  engine: 'this_release' | 'carried';
}): RunRecording {
  const reason: RecordingReason = input.authorTest ? 'author_test' : 'team_setting';
  const keepsValues = input.authorTest || input.setting.keep;
  if (keepsValues) return { level: 'values', reason };
  return { level: input.engine === 'this_release' ? 'places' : 'none', reason };
}

/** The engine's recording option for a run at `level`. A run that records
 *  values keeps up to `STEP_VALUE_BYTES` of them: the engine's own default
 *  (256 KB) ran out partway through an ordinary loop. */
export function engineRecordingOf(level: TraceLevel): Recording {
  return level === 'values' ? { level, maxValueBytes: STEP_VALUE_BYTES } : { level };
}

export function isTraceLevel(value: string | null | undefined): value is TraceLevel {
  return (TRACE_LEVELS as readonly (string | null | undefined)[]).includes(value);
}

export function isRecordingReason(value: string | null | undefined): value is RecordingReason {
  return (RECORDING_REASONS as readonly (string | null | undefined)[]).includes(value);
}
