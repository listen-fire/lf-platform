import "./app.css";

import { createRoot } from "react-dom/client";
import { STORY_RESULT_META_KEY } from "platform-constants/story_app";

import { AutomationDiagram } from "../automation-diagram";
import { ValidityNotice } from "../notices";
import type { DiagramView } from "../view";
import { connectToHost, type HostContext, type ToolResult } from "./app-host";

/**
 * The IN-CHAT MOUNT: the same diagram, drawn inside the conversation.
 *
 * It draws whatever diagram the host hands it and knows nothing else: no
 * fetching, no session, no second round trip, because the sandbox around an
 * app blocks every request it could make.
 *
 * TWO ARRIVALS, ONE WINNER. A fresh call's result rides the live
 * `ui/notifications/tool-result` push. Reopening a chat mounts this same view
 * for a call that already finished, and a host answering that gap may push the
 * notification before this script's own listener exists, or fold it into the
 * `ui/initialize` reply instead (`HostContext.toolResult`, see `app-host`).
 * Either can arrive in either order, so the FIRST diagram wins and nothing
 * after it changes the panel.
 *
 * DEGRADES TO THE LINK. If no diagram ever arrives (an older host, a result
 * whose metadata was dropped, an automation with an error) this shows the link
 * the tool has always returned. Never a blank panel.
 */

const ROOT_ID = "diagram-root";
const EXPANDED_MIN_HEIGHT = 720;

type Panel = { phase: "waiting" } | { phase: "diagram"; view: DiagramView } | { phase: "link"; name?: string; storyUrl?: string };

function AppPanel({ panel, onOpen, onExpandedChange }: { panel: Panel; onOpen: (url: string) => void; onExpandedChange: (expanded: boolean) => void }) {
  switch (panel.phase) {
    case "diagram":
      return (
        <div className="lf-app">
          <div className="lf-diagram">
            <ValidityNotice validity={panel.view.movement.validity} />
          </div>
          <AutomationDiagram view={panel.view} layout="stacked-fixed" onExpandedChange={onExpandedChange} />
        </div>
      );
    case "waiting":
      return <Card line="Drawing the picture…" />;
    case "link": {
      const url = panel.storyUrl;
      return (
        <Card
          name={panel.name}
          line={url ? "The picture of what it does opens in your browser." : "There’s no picture to show for this one."}
          action={url ? { label: "Open the picture", run: () => onOpen(url) } : undefined}
        />
      );
    }
    default:
      return unhandled(panel);
  }
}

/** Everything that isn't the diagram: the wait, and the fallback to the link. */
function Card({ name, line, action }: { name?: string; line: string; action?: { label: string; run: () => void } }) {
  return (
    <div className="lf-app lf-app__card">
      <span className="lf-app__brand">listen-fire</span>
      <h1 className="lf-app__name">{name ?? "This automation"}</h1>
      <p className="lf-app__line">{line}</p>
      {action ? (
        <button type="button" onClick={action.run} className="lf-app__open">
          {action.label}
        </button>
      ) : null}
    </div>
  );
}

/**
 * Read the diagram out of the result, and failing that, enough of it to offer
 * the link. The tool's text content is the automation as the agent sees it,
 * so the fallback needs no extra field: it reads the same body.
 */
function readResult(result: ToolResult): Panel {
  const view = result._meta?.[STORY_RESULT_META_KEY];
  if (isDiagramView(view)) return { phase: "diagram", view };
  const text = result.content?.find((part) => part.type === "text")?.text;
  if (!text) return { phase: "link" };
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body !== "object" || body === null) return { phase: "link" };
    const name = "name" in body && typeof body.name === "string" ? body.name : undefined;
    const storyUrl = "storyUrl" in body && typeof body.storyUrl === "string" ? body.storyUrl : undefined;
    return { phase: "link", ...(name === undefined ? {} : { name }), ...(storyUrl === undefined ? {} : { storyUrl }) };
  } catch {
    return { phase: "link" };
  }
}

/** The server's own projection, checked at the edge it crosses: an object
 *  with the drawing and its fact sheets. */
function isDiagramView(value: unknown): value is DiagramView {
  return (
    typeof value === "object" &&
    value !== null &&
    "xml" in value &&
    typeof value.xml === "string" &&
    "steps" in value &&
    Array.isArray(value.steps) &&
    "movement" in value &&
    typeof value.movement === "object"
  );
}

/**
 * `containerDimensions` collapses to one of two modes (SEP-1865's size
 * contract): a number on `height` means the host is authoritative and wants
 * us to fill it; otherwise we choose, and the diagram's own height (a 360px
 * canvas and the step panel under it) is what we report.
 */
type HeightMode = "fixed" | "ours";

function heightMode(dimensions: HostContext["containerDimensions"]): HeightMode {
  return dimensions && typeof dimensions.height === "number" ? "fixed" : "ours";
}

function unhandled(value: never): never {
  throw new Error(`unhandled case: ${JSON.stringify(value)}`);
}

const mount = document.getElementById(ROOT_ID);

if (mount) {
  const host = connectToHost({ name: "Listen-Fire automation diagram", version: "1.0.0" });
  const root = createRoot(mount);
  let mode: HeightMode = "ours";
  let maxHeight: number | undefined;
  let lastReported: { width: number; height: number } | undefined;

  const applyHeight = () => {
    mount.style.height = mode === "fixed" ? "100%" : "auto";
    mount.style.maxHeight = mode === "ours" && typeof maxHeight === "number" ? `${maxHeight}px` : "";
  };

  // `#diagram-root`'s own box, not the root element's `client*`, which always
  // reports the iframe's current size rather than what the content needs.
  const reportIfChanged = () => {
    const box = mount.getBoundingClientRect();
    const width = Math.round(box.width);
    const height = Math.round(box.height);
    if (lastReported && lastReported.width === width && lastReported.height === height) return;
    lastReported = { width, height };
    host.reportSize(width, height);
  };

  // One report per frame, never repeating an unchanged size.
  let reportScheduled = false;
  const scheduleReport = () => {
    if (reportScheduled) return;
    reportScheduled = true;
    requestAnimationFrame(() => {
      reportScheduled = false;
      reportIfChanged();
    });
  };
  new ResizeObserver(scheduleReport).observe(mount);

  // The expanded diagram is position: fixed, so it leaves the flow that sizes
  // this iframe. Ask the host for the whole window; whether or not it agrees,
  // the frame stays tall while expanded so the overlay is never clipped small.
  const onExpandedChange = (expanded: boolean) => {
    mount.style.minHeight = expanded ? `${EXPANDED_MIN_HEIGHT}px` : "";
    scheduleReport();
    void host.requestDisplayMode(expanded ? "fullscreen" : "inline");
  };

  let hasDiagram = false;
  const draw = (panel: Panel) => {
    if (hasDiagram) return;
    if (panel.phase === "diagram") hasDiagram = true;
    root.render(<AppPanel panel={panel} onOpen={(url) => host.openLink(url)} onExpandedChange={onExpandedChange} />);
    applyHeight();
    requestAnimationFrame(scheduleReport);
  };

  draw({ phase: "waiting" });
  // Before connecting, always: the host may deliver the result the moment we
  // say we are ready, and a notification with no handler is simply lost.
  host.onToolResult((result) => draw(readResult(result)));
  void host.connect().then((context) => {
    const dimensions = context?.containerDimensions;
    mode = heightMode(dimensions);
    maxHeight = dimensions?.maxHeight;
    const font = context?.styles?.variables?.["--font-sans"];
    if (font) document.documentElement.style.setProperty("--app-font-sans", font);
    if (context?.toolResult) draw(readResult(context.toolResult));
    applyHeight();
    scheduleReport();
  });
}
