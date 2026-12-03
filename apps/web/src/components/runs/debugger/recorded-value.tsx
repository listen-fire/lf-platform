// A value as a recorded run kept it. A missing value says why: the run kept
// no values (off, or deleted after its days), or its value limit ran out
// before the step; a value the trace could not record says why; each cut the
// trace made is said beside the value, never hidden inside it.

"use client";

import { useState } from "react";

import { VALUE_LIMIT_RAN_OUT, isLeftOut, type RecordedValue, type ShownValue } from "platform-constants/run_steps";

export const NOT_KEPT = "values not kept";

function count(n: number): string {
  return n.toLocaleString("en-US");
}

/** Each cut in words: "first 20 of 312 items", "2,000 of 9,412 characters". */
export function cutWords(value: RecordedValue, limits: { items: number; chars: number } = { items: 20, chars: 2000 }): string[] {
  return (value.cuts ?? []).map((cut) => {
    const where = cut.at === "" ? "" : ` at ${cut.at}`;
    return "items" in cut
      ? `first ${count(Math.min(limits.items, cut.items))} of ${count(cut.items)} items${where}`
      : `${count(Math.min(limits.chars, cut.chars))} of ${count(cut.chars)} characters${where}`;
  });
}

/** The value as text: JSON, with text unquoted only at the top level. */
export function valueText(value: ShownValue): string {
  if (value === null) return NOT_KEPT;
  if (isLeftOut(value)) return VALUE_LIMIT_RAN_OUT;
  if (value.unrecorded !== undefined) return `not recorded: ${value.unrecorded}`;
  return JSON.stringify(value.value, null, 1) ?? "null";
}

const PREVIEW_LINES = 2;
// Pretty-printed JSON puts one short token per line, so a line count alone
// would let one very long string through; the character cap catches that.
const PREVIEW_CHARS = 160;

/** The first two lines of a value, or less when they are long; `cut` says there is more to show. */
export function previewOf(text: string): { preview: string; cut: boolean } {
  const lines = text.split("\n");
  const head = lines.slice(0, PREVIEW_LINES).join("\n");
  if (lines.length <= PREVIEW_LINES && head.length <= PREVIEW_CHARS) return { preview: text, cut: false };
  return { preview: head.length > PREVIEW_CHARS ? head.slice(0, PREVIEW_CHARS) : head, cut: true };
}

/** `note` says what the value cannot show (a graph missing some writes). */
export function RecordedValueText({ value, note }: { value: ShownValue; note?: string }) {
  const [open, setOpen] = useState(false);
  if (value === null) return <span className="italic text-faint">{NOT_KEPT}</span>;
  if (isLeftOut(value)) return <span className="italic text-faint">{VALUE_LIMIT_RAN_OUT}</span>;
  if (value.unrecorded !== undefined) return <span className="italic text-faint">{valueText(value)}</span>;
  const cuts = cutWords(value);
  const text = valueText(value);
  const { preview, cut } = previewOf(text);
  return (
    <span>
      <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{cut && !open ? `${preview}…` : text}</span>
      {cut && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((was) => !was)}
          className="mt-0.5 block cursor-pointer border-0 bg-transparent p-0 font-sans text-[11.5px] text-dim hover:text-ink"
        >
          {open ? "Show less" : "Show more"}
        </button>
      )}
      {cuts.map((words) => (
        <span key={words} className="block font-sans text-[11.5px] text-faint">
          {words}
        </span>
      ))}
      {note !== undefined && <span className="block font-sans text-[11.5px] text-faint">{note}</span>}
    </span>
  );
}
