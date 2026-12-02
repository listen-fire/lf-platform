"use client";

import type { Ref } from "react";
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

export function ExpandButton({ expanded, onToggle, buttonRef }: { expanded: boolean; onToggle(): void; buttonRef?: Ref<HTMLButtonElement> }) {
  return (
    <button
      ref={buttonRef}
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

/** The part of a key press the overlay reads, so tests can supply plain objects. */
export type KeyPress = Pick<KeyboardEvent, "key" | "shiftKey" | "preventDefault">;

/** What the overlay needs from the page it covers, injectable so the wiring
 *  can be tested without a DOM. `window` and `document.body` satisfy it. */
export interface OverlayEnvironment {
  keys: {
    addEventListener(type: "keydown", listener: (event: KeyPress) => void): void;
    removeEventListener(type: "keydown", listener: (event: KeyPress) => void): void;
  };
  body: { style: { overflow: string } };
}

/**
 * While expanded: Esc leaves, Tab stays inside, and the page behind does not
 * scroll. Returns the undo, which restores the scroll style exactly as found.
 */
export function engageOverlay(env: OverlayEnvironment, handlers: { onEscape(): void; onTab(event: KeyPress): void }): () => void {
  const previousOverflow = env.body.style.overflow;
  const onKey = (event: KeyPress) => {
    if (event.key === "Escape") handlers.onEscape();
    else if (event.key === "Tab") handlers.onTab(event);
  };
  env.body.style.overflow = "hidden";
  env.keys.addEventListener("keydown", onKey);
  return () => {
    env.keys.removeEventListener("keydown", onKey);
    env.body.style.overflow = previousOverflow;
  };
}
