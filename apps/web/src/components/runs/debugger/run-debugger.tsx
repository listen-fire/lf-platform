"use client";

// A recorded run as a debugger, like Chrome DevTools: one whole file at a time,
// step controls, and beside the code the step, the names in scope, the call
// stack and the writes so far. It opens on the step that failed, else the last.
// Below 900px of its own width the panels sit under the code.

import { useEffect, useMemo, useRef, useState } from "react";

import {
  buildDebugSteps,
  failureStep,
  linesRan,
  scopeAt,
  stackAt,
  stepOut,
  stepOver,
  valuesLeftOut,
  writesUpTo,
} from "platform-constants/run_steps";
import { STEP_VALUE_BYTES_WORDS } from "platform-constants/step_values";

import { CodeView } from "./code-view";
import { CallStack, Panel, ScopeList, ThisStep, WritesSoFar } from "./panels";
import { RunHeader, type RunPageData } from "./run-header";
import { StepControls, actionOfKey, type StepAction } from "./step-controls";

export type DebuggerPage = Extract<RunPageData, { kind: "debugger" }>;

/** The one line above the panels that says what happened to the values. */
export function valuesNotice(page: Pick<DebuggerPage, "values" | "valuesDays" | "recordingReason">): string | null {
  switch (page.values) {
    case "off":
      return "Step values are off for this team. A team admin can turn them on in Settings.";
    case "deleted":
      return `This run's step values were deleted after ${page.valuesDays ?? 30} days.`;
    case "lf":
      return "This team's automations run in a cloud lf, which keeps no step values.";
    case "kept":
      return page.recordingReason === "author_test" ? "This run was started as a test, so it keeps its step values." : null;
  }
}

/** The line that says the run's value limit ran out, and how many steps
 *  it left without their values; none when it never ran out. */
export function leftOutNotice(steps: number): string | null {
  if (steps === 0) return null;
  return `The run's value limit (${STEP_VALUE_BYTES_WORDS}) ran out: ${steps.toLocaleString("en-US")} step${steps === 1 ? "" : "s"} kept no values.`;
}

function inField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

export function RunDebugger(props: { page: DebuggerPage; now: Date }) {
  const { page } = props;
  const steps = useMemo(() => buildDebugSteps({ trace: page.trace, firedFunction: page.firedFunction }), [page.trace, page.firedFunction]);
  const failed = failureStep(steps);
  const opening = failed ?? steps.length - 1;
  const [at, setAt] = useState(opening);
  const [viewing, setViewing] = useState<string | null>(null);
  // A running run's page refetches: one that was watching its last step keeps up.
  const followed = useRef(steps.length);
  useEffect(() => {
    if (at === followed.current - 1) setAt(opening);
    followed.current = steps.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steps.length]);

  const step = steps[Math.min(at, steps.length - 1)];
  const files = page.files;
  const rootFile = files.find((f) => f.path === null) ?? files[0];
  const currentFile = step.place?.file ?? rootFile?.file ?? null;
  const shownFile = viewing ?? currentFile;
  const shown = files.find((f) => f.file === shownFile) ?? rootFile;
  const fileName = (file: string) => files.find((f) => f.file === file)?.name ?? "a file";

  const go = (index: number) => {
    setAt(Math.max(0, Math.min(steps.length - 1, index)));
    setViewing(null);
  };
  const act = (action: StepAction) => {
    switch (action) {
      case "back":
        return go(at - 1);
      case "forward":
      case "into":
        return go(at + 1);
      case "over":
        return go(stepOver(steps, at));
      case "out":
        return go(stepOut(steps, at));
      case "start":
        return go(0);
      case "end":
        return go(failed ?? steps.length - 1);
    }
  };

  const scope = scopeAt(steps, at);
  const writes = writesUpTo(steps, at);
  const stack = stackAt(steps, at, page.firedFunction);
  const frameName = stack[0]?.name ?? page.firedFunction;
  const notice = valuesNotice(page);
  const leftOut = useMemo(() => leftOutNotice(valuesLeftOut(page.trace)), [page.trace]);
  const failedStep = failed === null ? null : steps[failed];
  const landedBeforeFailure = failed === null ? 0 : writesUpTo(steps, failed).filter((w) => w.outcome === "landed").length;
  const thisWrite = writes.filter((w) => w.step === at).at(-1) ?? null;

  return (
    <div
      tabIndex={0}
      onKeyDown={(event) => {
        if (inField(event.target)) return;
        const action = actionOfKey(event);
        if (action === null) return;
        event.preventDefault();
        act(action);
      }}
      className="@container outline-none"
    >
      <RunHeader run={page.run} ranVersion={page.ranVersion} now={props.now} />
      {failedStep?.place != null && (
        <div className="mx-3 mt-3 rounded-xl border border-bad-line bg-bad-wash px-3.5 py-2.5 text-[13.5px] @[900px]:mx-6">
          <b className="font-semibold">
            Stopped in {fileName(failedStep.place.file)}, line {failedStep.place.line}
          </b>
          , after {landedBeforeFailure} write{landedBeforeFailure === 1 ? "" : "s"} landed.
          {page.run.failureReason !== null && (
            <div className="mt-[3px] font-mono text-[12px] text-red-800 [overflow-wrap:anywhere]">{page.run.failureReason}</div>
          )}
        </div>
      )}
      <div className="mx-3 mb-4 mt-3 grid grid-cols-1 overflow-hidden rounded-xl border border-line @[900px]:mx-6 @[900px]:mb-6 @[900px]:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col bg-[#fcfcfd]">
          <div className="flex overflow-x-auto border-b border-line bg-panel">
            {files.map((f) => (
              <button
                key={f.file}
                type="button"
                onClick={() => setViewing(f.file)}
                className={`flex items-center gap-1.5 whitespace-nowrap border-r border-line px-3.5 py-2 text-[12.5px] ${
                  f.file === shown?.file ? "bg-[#fcfcfd] font-medium text-ink shadow-[inset_0_-2px_0_theme(colors.accent.ink)]" : "text-dim"
                }`}
              >
                {f.file === currentFile && <span className="h-1.5 w-1.5 rounded-full bg-accent-ink" aria-label="the current step's file" />}
                {f.name}
              </button>
            ))}
          </div>
          <StepControls at={at} count={steps.length} failed={failed !== null} onAct={act} />
          {shown !== undefined && (
            <CodeView
              name={shown.name}
              text={shown.text}
              withheld={shown.withheld}
              lines={linesRan(steps, at, shown.file)}
              current={step.place !== null && step.place.file === shown.file ? step.place.line : null}
              failed={step.kind === "failure"}
              scope={scope}
              onGoto={go}
            />
          )}
        </div>
        <div className="min-w-0 border-t border-line bg-white @[900px]:border-l @[900px]:border-t-0">
          {notice !== null && <p className="border-b border-line px-3 py-2 text-[12px] text-dim">{notice}</p>}
          {leftOut !== null && <p className="border-b border-line px-3 py-2 text-[12px] text-dim">{leftOut}</p>}
          <Panel title="This step">
            <ThisStep
              step={step}
              fileName={step.place !== null ? fileName(step.place.file) : ""}
              event={page.event}
              write={thisWrite}
              failureReason={page.run.failureReason}
              showIds={page.values === "kept"}
            />
          </Panel>
          <Panel title="Scope">
            <ScopeList frameName={frameName} scope={scope} />
          </Panel>
          <Panel title="Call stack">
            <CallStack stack={stack} fileName={fileName} onGoto={go} />
          </Panel>
          <Panel title="Writes so far">
            <WritesSoFar writes={writes} showIds={page.values === "kept"} onGoto={go} />
          </Panel>
        </div>
      </div>
    </div>
  );
}
