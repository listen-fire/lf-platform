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
