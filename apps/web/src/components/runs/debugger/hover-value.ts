import type { ShownValue } from "platform-constants/run_steps";

import type { MvtToken } from "@/components/movements/movement-language";

export type ScopeEntries = Array<{ name: string; value: ShownValue; note?: string }>;

/** What hovering a token shows: the value its name holds at the current step.
 *  A name after `.` is a field and one after `:` an edge or type, never a
 *  variable, so a field called like a variable shows nothing. */
export function hoverValueOf(scope: ScopeEntries, tokens: MvtToken[], index: number): { name: string; value: ShownValue; note?: string } | null {
  const token = tokens[index];
  if (token === undefined || token.style !== "variableName") return null;
  const before = tokens[index - 1]?.text;
  if (before === "." || before === ":") return null;
  const name = token.text.replace(/^`|`$/g, "");
  const found = scope.find((entry) => entry.name === name);
  if (found === undefined) return null;
  return found.note === undefined ? { name, value: found.value } : { name, value: found.value, note: found.note };
}
