"use client";

import "bpmn-js/dist/assets/diagram-js.css";
import "bpmn-js/dist/assets/bpmn-js.css";
import "@listen-fire/bpmn/viewer.css";
import "./diagram.css";

import { useCallback, useEffect, useRef, useState } from "react";
import type NavigatedViewer from "bpmn-js/lib/NavigatedViewer";
import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import { styleDiagram } from "@listen-fire/bpmn/viewer";

import { engageOverlay, ExpandButton, nextExpanded, StepCard, type KeyPress } from "./focus-mode";
import { gestureStep, type TouchPoint } from "./gestures";
import { StepPanel } from "./step-panel";
import type { DiagramView } from "./view";

/**
 * The diagram the server drew, shown with bpmn-js's navigated viewer (pan and
 * zoom), and the "This step" panel beside it, or under it when the diagram has
 * less than 760px. Selecting a step on the canvas or in the panel's list shows
 * that step's own fields.
 *
 * `fill`: the canvas takes the remaining height (the editor, the link page).
 * `stacked-fixed`: the canvas is 360px high and the panel follows it (the chat
 * app, whose frame grows with its content).
 *
 * Expand covers the whole window with the diagram (an in-page overlay, so Esc
 * keeps working and no permission prompt appears); the selected step then
 * floats as a card instead of sitting in the hidden panel.
 */
export function AutomationDiagram({
  view,
  layout,
  onExpandedChange,
}: {
  view: DiagramView;
  layout: "fill" | "stacked-fixed";
  /** For a mount whose frame the overlay cannot cover by itself (the chat app's iframe). */
  onExpandedChange?(expanded: boolean): void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<Canvas | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const selectedRef = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const everToggled = useRef(false);

  const select = useCallback((id: string | null, options: { scroll?: boolean } = {}) => {
    const canvas = canvasRef.current;
    const previous = selectedRef.current;
    if (canvas !== null) {
      if (previous !== null) canvas.removeMarker(previous, "lf-selected");
      if (id !== null) {
        canvas.addMarker(id, "lf-selected");
        if (options.scroll === true) canvas.scrollToElement(id);
      }
    }
    selectedRef.current = id;
    setSelected(id);
  }, []);

  useEffect(() => {
    const container = host.current;
    if (container === null) return;
    let viewer: NavigatedViewer | null = null;
    let resizeWatch: ResizeObserver | null = null;
    let cancelled = false;
    const stepIds = new Set(view.steps.map((step) => step.id));
    setFailed(false);
    selectedRef.current = null;
    setSelected(null);

    void (async () => {
      const { default: Viewer } = await import("bpmn-js/lib/NavigatedViewer");
      if (cancelled) return;
      viewer = new Viewer({ container });
      try {
        await viewer.importXML(view.xml);
      } catch {
        if (!cancelled) setFailed(true);
        return;
      }
      if (cancelled) return;
      styleDiagram(viewer);
      const canvas = viewer.get<Canvas>("canvas");
      canvasRef.current = canvas;
      // The canvas measures itself once; without this a window resize or a
      // layout change leaves it drawing into a stale size.
      resizeWatch = new ResizeObserver(() => canvas.resized());
      resizeWatch.observe(container);
      for (const id of stepIds) canvas.addMarker(id, "lf-selectable");
      initialView(canvas);
      viewer.get<EventBus>("eventBus").on<{ element: { id: string; labelTarget?: { id: string } } }>("element.click", (event) => {
        // A click on an event's name selects the event.
        const id = event.element.labelTarget?.id ?? event.element.id;
        select(stepIds.has(id) ? id : null);
      });
    })();

    const detachTouch = touchGestures(container, () => canvasRef.current);
    return () => {
      cancelled = true;
      detachTouch();
      resizeWatch?.disconnect();
      canvasRef.current = null;
      viewer?.destroy();
    };
  }, [view.xml, view.steps, select]);

  useEffect(() => {
    if (!everToggled.current) {
      everToggled.current = true;
      return;
    }
    // The Expand and Exit buttons are one element: focusing it puts focus
    // inside the overlay on enter and back on the opener on exit.
    expandButton.current?.focus();
    onExpandedChange?.(expanded);
  }, [expanded, onExpandedChange]);

  useEffect(() => {
    if (!expanded) return;
    return engageOverlay(
      { keys: window, body: document.body },
      { onEscape: () => setExpanded((current) => nextExpanded(current, "escape")), onTab: (event) => keepFocusInside(event, root.current) },
    );
  }, [expanded]);

  const zoom = (by: number | "fit") => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    if (by === "fit") canvas.zoom("fit-viewport");
    else canvas.zoom(canvas.zoom() * by);
  };

  return (
    <div
      ref={root}
      className={`lf-diagram ${layout === "fill" ? "lf-diagram--fill" : "lf-diagram--stacked"}${expanded ? " lf-diagram--expanded" : ""}`}
      data-renderer-version={view.rendererVersion}
      {...(expanded ? { role: "dialog", "aria-modal": true, "aria-label": "Automation diagram, expanded" } : {})}
    >
      <div className="lf-diagram__body">
        <div className="lf-diagram__stage">
          <div className="lf-diagram__tools">
            <button type="button" className="lf-diagram__ic" aria-label="Zoom out" onClick={() => zoom(1 / 1.2)}>
              −
            </button>
            <button type="button" className="lf-diagram__ic" aria-label="Zoom in" onClick={() => zoom(1.2)}>
              +
            </button>
            <button type="button" className="lf-diagram__ic" onClick={() => zoom("fit")}>
              Fit
            </button>
            <ExpandButton buttonRef={expandButton} expanded={expanded} onToggle={() => setExpanded((current) => nextExpanded(current, "toggle"))} />
          </div>
          <div ref={host} className="lf-diagram__canvas" />
          {expanded ? <StepCard steps={view.steps} selected={selected} onClose={() => select(null)} /> : null}
          {failed ? <p className="lf-diagram__dim lf-diagram__failed">This diagram couldn’t be drawn.</p> : null}
        </div>
        <StepPanel steps={view.steps} selected={selected} onSelect={(id) => select(id, { scroll: true })} />
      </div>
    </div>
  );
}

/** aria-modal alone does not stop Tab reaching the page behind the overlay. */
function keepFocusInside(event: KeyPress, overlay: HTMLElement | null): void {
  if (overlay === null) return;
  const focusable = Array.from(overlay.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])")).filter(
    (element) => !element.hasAttribute("disabled"),
  );
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (first === undefined || last === undefined) return;
  const active = document.activeElement;
  if (!overlay.contains(active)) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

/** Fit, never above 1; when fitting would shrink the text below 0.6, hold 0.6
 *  and start at the left edge, where the start is. */
function initialView(canvas: Canvas): void {
  const fitted = canvas.zoom("fit-viewport");
  if (fitted > 1) canvas.zoom(1);
  if (fitted >= 0.6) return;
  canvas.zoom(0.6);
  const { inner, outer, scale } = canvas.viewbox();
  canvas.viewbox({ x: inner.x - 24 / scale, y: inner.y - 24 / scale, width: outer.width / scale, height: outer.height / scale });
}

/**
 * One finger pans and two fingers zoom about their midpoint. diagram-js has no
 * touch module since v12; a mouse keeps bpmn-js's own drag and wheel.
 */
function touchGestures(container: HTMLElement, canvasOf: () => Canvas | null): () => void {
  const points = new Map<number, TouchPoint>();
  const sample = (): TouchPoint[] => [...points.values()];
  const local = (event: PointerEvent): TouchPoint => {
    const box = container.getBoundingClientRect();
    return { id: event.pointerId, x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const down = (event: PointerEvent) => {
    if (event.pointerType !== "touch") return;
    points.set(event.pointerId, local(event));
  };
  const move = (event: PointerEvent) => {
    if (event.pointerType !== "touch" || !points.has(event.pointerId)) return;
    const canvas = canvasOf();
    const before = sample();
    points.set(event.pointerId, local(event));
    if (canvas === null) return;
    const step = gestureStep(before, sample());
    if (step.dx !== 0 || step.dy !== 0) canvas.scroll({ dx: step.dx, dy: step.dy });
    if (step.scale !== 1) canvas.zoom(canvas.zoom() * step.scale, { x: step.cx, y: step.cy });
  };
  const up = (event: PointerEvent) => {
    points.delete(event.pointerId);
  };
  container.addEventListener("pointerdown", down);
  container.addEventListener("pointermove", move);
  container.addEventListener("pointerup", up);
  container.addEventListener("pointercancel", up);
  return () => {
    container.removeEventListener("pointerdown", down);
    container.removeEventListener("pointermove", move);
    container.removeEventListener("pointerup", up);
    container.removeEventListener("pointercancel", up);
  };
}
