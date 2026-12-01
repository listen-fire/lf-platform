"use client";

// The debugger's step buttons. Below 900px of the debugger's own width they
// keep their icons and drop their words.

import { ArrowDownToLine, ArrowUpFromLine, ChevronLeft, ChevronRight, Redo2 } from "lucide-react";

export type StepAction = "back" | "over" | "into" | "out" | "forward" | "start" | "end";

const BUTTON =
  "inline-flex h-7 min-w-[30px] items-center gap-1.5 rounded-[7px] border border-line-strong bg-white px-2 text-[12px] font-medium text-ink hover:bg-panel disabled:opacity-40";

/** The action a key asks for on the focused debugger, or null for any other key. */
export function actionOfKey(key: { key: string; shiftKey: boolean }): StepAction | null {
  switch (key.key) {
    case "F10":
      return "over";
    case "F11":
      return key.shiftKey ? "out" : "into";
    case "ArrowLeft":
      return "back";
    case "ArrowRight":
      return "forward";
    default:
      return null;
  }
}

export function StepControls(props: {
  at: number;
  count: number;
  failed: boolean;
  onAct(action: StepAction): void;
}) {
  const first = props.at === 0;
  const last = props.at === props.count - 1;
  const button = (action: StepAction, title: string, icon: React.ReactNode, label: string | null, disabled: boolean) => (
    <button type="button" title={title} aria-label={title} disabled={disabled} onClick={() => props.onAct(action)} className={BUTTON}>
      {icon}
      {label !== null && <span className="hidden text-dim @[900px]:inline">{label}</span>}
    </button>
  );
  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-line px-2 py-1.5">
      {button("back", "Step back (←)", <ChevronLeft size={15} />, null, first)}
      {button("over", "Step over (F10)", <Redo2 size={15} />, "Over", last)}
      {button("into", "Step into (F11)", <ArrowDownToLine size={15} />, "Into", last)}
      {button("out", "Step out (Shift+F11)", <ArrowUpFromLine size={15} />, "Out", last)}
      {button("forward", "Step forward (→)", <ChevronRight size={15} />, null, last)}
      <button type="button" title="Back to the start" onClick={() => props.onAct("start")} disabled={first} className={BUTTON}>
        Start
      </button>
      <button
        type="button"
        title={props.failed ? "Where it failed" : "The last step"}
        onClick={() => props.onAct("end")}
        className={BUTTON}
      >
        {props.failed ? "Failure" : "End"}
      </button>
      <span className="ml-auto pr-1 text-[12px] text-faint">
        Step {props.at + 1} of {props.count}
      </span>
    </div>
  );
}
