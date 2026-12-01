// Whether a team's runs keep what each step saw, and for how long: a per-team
// setting in `automations.team_step_values`, changed from the team's settings
// page by a team admin. No row means off: Henry ruled step values off by
// default for every team, so a run keeps where each step ran and nothing from
// the event or a connected system. The hourly sweep (`sweep.ts`) deletes kept
// values past `days`, and every value of a team that turned them off.

import type { Recording } from 'engine-contracts';
import { DEFAULT_STEP_VALUE_DAYS, isStepValueDays, type StepValueDays } from 'platform-constants/step_values';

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

/** The engine's recording option for a run of a team with this setting. Never
 *  `none`: a team that keeps no values still steps through every line. */
export function recordingFor(setting: Pick<StepValuesSetting, 'keep'>): Recording {
  return setting.keep ? { level: 'values' } : { level: 'places' };
}
