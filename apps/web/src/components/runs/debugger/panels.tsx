"use client";

// The debugger's side panels: this step, the names in scope, the call stack and
// the writes so far, each collapsible.

import {
  recordedValueOf,
  writeShown,
  type DebugStep,
  type RecordedValue,
  type ScopeEntry,
  type ShownValue,
  type WriteShown,
  type WriteSoFar,
} from "platform-constants/run_steps";

import { prettyTarget } from "../run-summary";

import { RecordedValueText } from "./recorded-value";

const KIND_LABEL: Record<DebugStep["kind"], { label: string; tone: string }> = {
  start: { label: "event", tone: "bg-ink" },
  value: { label: "value", tone: "bg-dim" },
  call: { label: "call", tone: "bg-teal-700" },
  condition: { label: "condition", tone: "bg-amber-700" },
  walk: { label: "walk", tone: "bg-blue-600" },
  skipped: { label: "not recorded", tone: "bg-faint" },
  ai: { label: "AI", tone: "bg-violet-600" },
  read: { label: "read", tone: "bg-blue-600" },
  write: { label: "write", tone: "bg-accent-ink" },
  wait: { label: "wait", tone: "bg-dim" },
  failure: { label: "stopped", tone: "bg-bad" },
  statement: { label: "runs", tone: "bg-dim" },
};

export function Panel(props: { title: string; children: React.ReactNode }) {
  return (
    <details open className="group border-b border-line">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 bg-panel px-3 py-[7px] text-[11.5px] font-semibold uppercase tracking-[.05em] text-dim">
        <span className="text-[10px] group-open:rotate-90">▸</span>
        {props.title}
      </summary>
      <div className="px-3 py-2.5 text-[12.5px] leading-normal">{props.children}</div>
    </details>
  );
}

function Pairs(props: { pairs: Array<{ name: string; value: ShownValue; fresh?: boolean; note?: string }> }) {
  return (
    <dl className="my-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-[3px]">
      {props.pairs.map((pair) => (
        <div key={pair.name} className="contents">
          <dt className="font-mono text-[12px] text-dim">{pair.name}</dt>
          <dd className={`m-0 min-w-0 font-mono text-[12px] [font-variant-ligatures:none] ${pair.fresh ? "-ml-1 rounded bg-[#f3f7e6] px-1" : ""}`}>
            <RecordedValueText value={pair.value} note={pair.note} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function entryOf(step: DebugStep, kind: string): Record<string, unknown> | undefined {
  return step.entries.find((entry) => entry.kind === kind);
}

function pairsOf(record: unknown): Array<{ name: string; value: RecordedValue | null }> {
  if (typeof record !== "object" || record === null) return [];
  return Object.entries(record).map(([name, value]) => ({ name, value: recordedValueOf(value) }));
}

/** A written record by its type, and at the `values` level by its id too. */
export function recordLabel(record: NonNullable<WriteSoFar["record"]>, showIds: boolean): string {
  const system = record.target.includes(":") ? record.target.slice(0, record.target.indexOf(":")) : "";
  const name = `${prettyTarget(record.target)}${system !== "" ? ` (${system})` : ""}`;
  return showIds && record.externalId !== null ? `${name} ${record.externalId}` : name;
}

function StepDetail(props: {
  step: DebugStep;
  event: Record<string, unknown> | null;
  write: WriteSoFar | null;
  failureReason: string | null;
  showIds: boolean;
}) {
  const { step } = props;
  switch (step.kind) {
    case "start":
      return props.event === null ? (
        <p className="text-[12px] text-dim">This run kept no event.</p>
      ) : (
        <Pairs pairs={Object.entries(props.event).map(([name, value]) => ({ name, value: { value } }))} />
      );
    case "call": {
      const call = entryOf(step, "call");
      return <Pairs pairs={pairsOf(call?.args)} />;
    }
    case "condition": {
      const gate = entryOf(step, "gate");
      const reads = pairsOf(gate?.reads);
      return reads.length > 0 ? (
        <>
          <p className="text-[12px] text-dim">It read:</p>
          <Pairs pairs={reads} />
        </>
      ) : null;
    }
    case "write": {
      const write = props.write;
      if (write === null) return null;
      return (
        <>
          {write.record !== null && (
            <p className="text-[12px] text-dim">
              {recordLabel(write.record, props.showIds)} · {write.record.action}
            </p>
          )}
          <Pairs
            pairs={
              write.values !== null && typeof write.values.value === "object" && write.values.value !== null
                ? Object.entries(write.values.value).map(([name, value]) => ({ name, value: { value } }))
                : []
            }
          />
          {write.outcome === "failed" && <RecordedValueText value={recordedValueOf(entryOf(step, "write")?.error)} />}
        </>
      );
    }
    case "failure": {
      const message = recordedValueOf(entryOf(step, "failure")?.message);
      return (
        <div className="my-1.5 rounded-lg border border-bad-line bg-bad-wash px-2.5 py-[7px] font-mono text-[12px] text-red-800 [overflow-wrap:anywhere]">
          {typeof message?.value === "string" ? message.value : props.failureReason ?? "It failed here."}
        </div>
      );
    }
    case "wait":
      return <p className="text-[12px] text-dim">The run waited here, then carried on when it woke.</p>;
    case "skipped":
      return <p className="text-[12px] text-dim">The trace follows the first iterations of a walk only.</p>;
    case "value":
      return <Pairs pairs={step.sets} />;
    case "walk":
    case "ai":
    case "read":
    case "statement":
      return null;
  }
}

export function ThisStep(props: {
  step: DebugStep;
  fileName: string;
  event: Record<string, unknown> | null;
  write: WriteSoFar | null;
  failureReason: string | null;
  showIds: boolean;
}) {
  const kind = KIND_LABEL[props.step.kind];
  return (
    <>
      <div className="mb-1.5 text-[13px] font-semibold">
        <span className={`mr-1.5 rounded-[5px] px-1.5 py-px text-[10.5px] font-semibold text-white ${kind.tone}`}>{kind.label}</span>
        {props.step.title}
      </div>
      {props.step.place !== null && (
        <div className="text-[12px] text-dim">
          {props.fileName}, line {props.step.place.line}
        </div>
      )}
      <StepDetail step={props.step} event={props.event} write={props.write} failureReason={props.failureReason} showIds={props.showIds} />
    </>
  );
}

export function ScopeList(props: { frameName: string; scope: ScopeEntry[] }) {
  if (props.scope.length === 0) return <span className="text-[12px] text-dim">Nothing set yet in {props.frameName}.</span>;
  return (
    <>
      <p className="mb-1 text-[12px] text-dim">Local · {props.frameName}</p>
      <Pairs pairs={props.scope} />
    </>
  );
}

export function CallStack(props: {
  stack: Array<{ name: string; file: string; line: number; step: number }>;
  fileName(file: string): string;
  onGoto(step: number): void;
}) {
  return (
    <>
      {props.stack.map((frame, index) => (
        <button
          key={`${frame.name}:${frame.step}`}
          type="button"
          onClick={() => props.onGoto(frame.step)}
          className={`flex w-full justify-between gap-2.5 rounded-md px-2 py-1 text-left text-[12.5px] hover:bg-panel ${index === 0 ? "bg-accent-wash font-medium" : ""}`}
        >
          <span>{frame.name}</span>
          <span className="whitespace-nowrap text-[11.5px] text-faint">
            {props.fileName(frame.file)}:{frame.line}
          </span>
        </button>
      ))}
    </>
  );
}

const OUTCOME_TAG: Record<WriteShown, { label: string; tone: string }> = {
  landed: { label: "landed", tone: "bg-ok-wash text-ok" },
  // Into the run's own graph: nothing was meant to reach a system.
  written: { label: "written", tone: "bg-panel text-dim" },
  not_landed: { label: "not landed", tone: "bg-panel text-dim" },
  failed: { label: "refused", tone: "bg-red-100 text-bad" },
};

export function WritesSoFar(props: { writes: WriteSoFar[]; showIds: boolean; onGoto(step: number): void }) {
  if (props.writes.length === 0) return <span className="text-[12px] text-dim">None yet.</span>;
  return (
    <>
      {props.writes.map((write) => {
        const tag = OUTCOME_TAG[writeShown(write.outcome, write.into)];
        const record = write.record;
        return (
          <button
            key={`${write.step}:${write.line}`}
            type="button"
            onClick={() => props.onGoto(write.step)}
            className="flex w-full justify-between gap-2 border-t border-line py-1 text-left text-[12.5px] first:border-t-0"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {record !== null ? recordLabel(record, props.showIds) : `line ${write.line}`}
            </span>
            <span className={`h-fit whitespace-nowrap rounded-[5px] px-1.5 text-[11px] ${tag.tone}`}>{tag.label}</span>
          </button>
        );
      })}
    </>
  );
}
