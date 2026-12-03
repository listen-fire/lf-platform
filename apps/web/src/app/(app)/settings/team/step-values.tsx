/**
 * Whether this team's runs keep what each step saw, and for how long. Off by
 * default: a run then keeps where each step ran, so its page still steps
 * through every line, and says "values not kept" where a value would be.
 * The days chosen are how long a failed run keeps its values; a run that
 * succeeded keeps them 7 days at most. Runs an author starts to test keep
 * their values either way, for the same periods, so an author (or their
 * agent) can check what a run saw. Turning
 * values off takes a second click, because the sweep then deletes what was
 * kept within the hour. The card is drawn from props alone, so the page owns
 * the queries.
 */

import { STEP_VALUE_DAYS, SUCCEEDED_RUN_VALUE_DAYS, type StepValueDays } from "platform-constants/step_values";

import { Button } from "@/components/ui";

import { Card } from "../card";

export const TURN_OFF_CONSEQUENCE =
  "The values kept from runs a listener started are deleted within the hour. Test runs keep theirs until their days are up.";

/** How long runs keep their values, in words: one period when the team's
 *  days are no longer than a succeeded run's, else one for each outcome. */
function periods(days: StepValueDays): string {
  return days <= SUCCEEDED_RUN_VALUE_DAYS
    ? `for ${days} days`
    : `for ${SUCCEEDED_RUN_VALUE_DAYS} days when they succeed, and ${days} days when they fail`;
}

export function stepValuesSummary(keep: boolean, days: StepValueDays): string {
  return keep
    ? `On: runs keep what each step saw ${periods(days)}, then delete it.`
    : "Off: runs keep where each step ran, not what it saw.";
}

export function testRunsLine(days: StepValueDays): string {
  return `Runs you start to test keep what each step saw either way, ${periods(days)}.`;
}

export interface StepValuesCardProps {
  keep: boolean;
  days: StepValueDays;
  /** Only a team admin changes it. */
  canChange: boolean;
  /** The first click on "Turn off" happened; the consequence awaits the second. */
  confirmingOff: boolean;
  busy: boolean;
  error: string | null;
  onChange: (change: { keep: boolean; days: StepValueDays }) => void;
  onAskOff: () => void;
  onCancelOff: () => void;
}

export function StepValuesCard(props: StepValuesCardProps) {
  return (
    <Card testId="step-values">
      <p className="text-[13px] font-semibold text-ink">Step values</p>
      <p className="mt-1 text-[12px] leading-relaxed text-dim" data-testid="step-values-current">
        {stepValuesSummary(props.keep, props.days)}
      </p>
      <p className="text-[12px] leading-relaxed text-faint" data-testid="step-values-test-runs">
        {testRunsLine(props.days)}
      </p>
      {!props.canChange ? (
        <p className="mt-3 text-[12px] text-dim" data-testid="step-values-read-only">
          Only team admins can change it.
        </p>
      ) : props.confirmingOff ? (
        <div className="mt-3" data-testid="step-values-confirm">
          <p className="text-[12px] leading-relaxed text-gray-700" data-testid="step-values-consequence">
            {TURN_OFF_CONSEQUENCE}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => props.onChange({ keep: false, days: props.days })}
              disabled={props.busy}
              data-testid="step-values-confirm-off"
            >
              {props.busy ? "Turning off…" : "Turn values off"}
            </Button>
            <button
              onClick={props.onCancelOff}
              disabled={props.busy}
              className="rounded px-2 py-1 text-[12px] text-dim hover:bg-panel disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            role="switch"
            aria-checked={props.keep}
            disabled={props.busy}
            onClick={() => (props.keep ? props.onAskOff() : props.onChange({ keep: true, days: props.days }))}
            className="inline-flex items-center gap-2 text-[12px] text-ink disabled:opacity-50"
            data-testid="step-values-switch"
          >
            <span
              className={`relative inline-block h-4 w-7 rounded-full transition-colors ${props.keep ? "bg-accent-ink" : "bg-line-strong"}`}
            >
              <span
                className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${props.keep ? "left-3.5" : "left-0.5"}`}
              />
            </span>
            Keep step values
          </button>
          <div className="inline-flex shrink-0 rounded-md border border-line p-0.5" data-testid="step-values-days">
            {STEP_VALUE_DAYS.map((days) => (
              <button
                key={days}
                type="button"
                disabled={props.busy}
                aria-pressed={days === props.days}
                onClick={() => days !== props.days && props.onChange({ keep: props.keep, days })}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60 ${
                  days === props.days ? "bg-ink text-white" : "text-dim hover:text-ink"
                }`}
              >
                {days} days
              </button>
            ))}
          </div>
        </div>
      )}
      {props.error !== null && (
        <p className="mt-2 text-[12px] text-bad" data-testid="step-values-error">
          {props.error}
        </p>
      )}
    </Card>
  );
}
