/** How many days a team may keep its runs' step values: the choices on the
 *  team's settings page, and the only values the setting's table accepts. */
export const STEP_VALUE_DAYS = [7, 30, 90] as const;
export type StepValueDays = (typeof STEP_VALUE_DAYS)[number];

/** The period a team gets when it first turns values on, and the period test
 *  runs keep theirs for on a team that never chose one. */
export const DEFAULT_STEP_VALUE_DAYS: StepValueDays = 30;

export function isStepValueDays(days: number): days is StepValueDays {
  return (STEP_VALUE_DAYS as readonly number[]).includes(days);
}

/** The most a run keeps of what its steps saw: the engine's value budget, in
 *  bytes of the values' JSON text (Henry, 2026-12-03: 4 MB for every run). */
export const STEP_VALUE_BYTES = 4 * 1024 * 1024;

/** The budget in words, for a page that says it ran out. */
export const STEP_VALUE_BYTES_WORDS = `${STEP_VALUE_BYTES / (1024 * 1024)} MB`;

/** How long a run that succeeded keeps its values. A failed run keeps them for
 *  the team's days (Henry, 2026-12-03): it is the run someone debugs. */
export const SUCCEEDED_RUN_VALUE_DAYS = 7;

/** How many days a run's values are kept: the team's days, cut to
 *  `SUCCEEDED_RUN_VALUE_DAYS` for a run that succeeded. The cut only ever
 *  shortens, so a team that chose 7 days keeps every run's values 7 days. */
export function valueDaysOf(run: { succeeded: boolean; teamDays: StepValueDays }): number {
  return run.succeeded ? Math.min(SUCCEEDED_RUN_VALUE_DAYS, run.teamDays) : run.teamDays;
}
