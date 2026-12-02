"use client";

import type { StepFacts } from "@listen-fire/bpmn";
import { StepSheetView } from "./step-panel";

export type FocusAction = "toggle" | "escape";

/** Esc only ever leaves: pressing it in the normal layout must not enter. */
export function nextExpanded(expanded: boolean, action: FocusAction): boolean {
  switch (action) {
    case "toggle":
      return !expanded;
    case "escape":
      return false;
    default: {
      const unreachable: never = action;
      return unreachable;
    }
  }
}

export function ExpandButton({ expanded, onToggle }: { expanded: boolean; onToggle(): void }) {
  return (
    <button
      type="button"
      className="lf-diagram__ic"
      aria-label={expanded ? "Exit expanded diagram" : "Expand diagram to the whole window"}
      onClick={onToggle}
    >
      {expanded ? "Exit" : "Expand"}
    </button>
  );
}

/** The selected step's sheet, floated over the canvas while the step panel is
 *  hidden. Uses the panel's own rendering so the two never drift apart. */
export function StepCard({ steps, selected, onClose }: { steps: readonly StepFacts[]; selected: string | null; onClose(): void }) {
  const facts = selected === null ? undefined : steps.find((step) => step.id === selected);
  if (facts === undefined) return null;
  return (
    <aside className="lf-diagram__card" aria-label="Selected step">
      <button type="button" className="lf-diagram__ic lf-diagram__card-close" aria-label="Close step details" onClick={onClose}>
        ×
      </button>
      <StepSheetView facts={facts} onSelect={() => onClose()} showBack={false} />
    </aside>
  );
}
