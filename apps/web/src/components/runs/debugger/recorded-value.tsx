// A value as a recorded run kept it. A missing value says so; a value the
// trace could not record says why; each cut the trace made is said beside the
// value, never hidden inside it.

import type { RecordedValue } from "platform-constants/run_steps";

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
export function valueText(value: RecordedValue | null): string {
  if (value === null) return NOT_KEPT;
  if (value.unrecorded !== undefined) return `not recorded: ${value.unrecorded}`;
  return JSON.stringify(value.value, null, 1) ?? "null";
}

export function RecordedValueText({ value }: { value: RecordedValue | null }) {
  if (value === null) return <span className="italic text-faint">{NOT_KEPT}</span>;
  if (value.unrecorded !== undefined) return <span className="italic text-faint">{valueText(value)}</span>;
  const cuts = cutWords(value);
  return (
    <span>
      <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{valueText(value)}</span>
      {cuts.map((cut) => (
        <span key={cut} className="block font-sans text-[11.5px] text-faint">
          {cut}
        </span>
      ))}
    </span>
  );
}
