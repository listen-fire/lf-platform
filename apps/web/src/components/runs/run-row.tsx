"use client";

import Link from "next/link";
import { Play } from "lucide-react";

import type { RouterOutputs } from "@/lib/trpc";
import { formatRunCostUsd } from "@/lib/run-cost";
import { durationLabel, sinceLabel } from "@/lib/run-time";

export type RunHistoryRow =
  RouterOutputs["views"]["controlTower"]["listRunHistory"]["rows"][number];

const PILLS: Record<RunHistoryRow["outcome"], { label: string; tone: string }> = {
  running: { label: "Running", tone: "bg-live-wash text-live" },
  paused: { label: "Paused", tone: "bg-accent-wash text-accent-ink" },
  succeeded: { label: "Succeeded", tone: "bg-ok-wash text-ok" },
  partial: { label: "Partial", tone: "bg-accent-wash text-accent-ink" },
  failed: { label: "Failed", tone: "bg-red-100 text-bad" },
};

/** Stacked card below 680px of the page's own width, the three column row above it. */
export function RunRow(props: {
  run: RunHistoryRow;
  now: Date;
  busy: boolean;
  onStop(): void;
  onResume(): void;
  rerun?: React.ReactNode;
}) {
  const { run } = props;
  const pill = PILLS[run.outcome];
  const live = run.outcome === "running" || run.outcome === "paused";
  const name = run.automationId ? (
    <Link href={`/movements/${run.automationId}`} className="relative z-[1] font-semibold hover:underline">
      {run.automationName}
    </Link>
  ) : (
    <b className="font-semibold">{run.automationName}</b>
  );
  const meta = live
    ? `${run.firedBy} · started ${sinceLabel(run.startedAt, props.now)}`
    : [run.firedBy, durationLabel(run.durationMs), formatRunCostUsd(run.costMicrodollars)]
        .filter((part) => part !== "" && part !== "—")
        .join(" · ");

  return (
    <div
      className={`relative grid grid-cols-[1fr_auto] items-start gap-x-3.5 gap-y-1 border-t border-line px-3.5 py-3 first:border-t-0 hover:bg-panel/60 @[680px]:grid-cols-[76px_minmax(0,1fr)_auto] ${
        run.outcome === "failed" ? "bg-bad-wash" : ""
      }`}
    >
      {/* The whole row opens the run's page; the links and buttons on it sit above. */}
      <Link href={`/runs/${run.runId}`} aria-label={`Open the ${run.automationName} run`} className="absolute inset-0" />
      <span
        className={`col-start-1 row-start-1 mt-px justify-self-start rounded-full px-2 py-0.5 text-[11.5px] font-medium ${pill.tone}`}
      >
        {pill.label}
      </span>
      <div className="col-span-2 row-start-2 min-w-0 @[680px]:col-span-1 @[680px]:col-start-2 @[680px]:row-start-1">
        <div className="text-[13.5px] text-ink">
          {name}
          {run.did !== "" && <> · {run.did}</>}
        </div>
        <div className="mt-0.5 text-[12px] text-faint">{meta}</div>
        {run.outcome === "failed" && run.failureReason && (
          <div className="mt-1 break-words font-mono text-[11.5px] text-red-800 [overflow-wrap:anywhere]">
            {run.failureReason}
          </div>
        )}
      </div>
      <div className="relative z-[1] col-start-2 row-start-1 flex items-center gap-2.5 justify-self-end whitespace-nowrap text-[12px] text-dim @[680px]:col-start-3">
        {props.rerun}
        {run.resumable && (
          <button
            type="button"
            onClick={props.onResume}
            disabled={props.busy || run.cancelRequested}
            title="Carry on from where it stopped. Its cost limit applies afresh."
            className="inline-flex items-center gap-1 rounded-md border border-line-strong bg-white px-2 py-1 text-[12px] text-ink hover:bg-gray-50 disabled:opacity-50"
          >
            <Play size={12} /> Resume
          </button>
        )}
        {live ? (
          <button
            type="button"
            onClick={props.onStop}
            disabled={props.busy || run.cancelRequested}
            title="Stop this run and keep everything it already did"
            className="rounded-md border border-line-strong bg-white px-2 py-1 text-[12px] text-ink hover:bg-gray-50 disabled:opacity-50"
          >
            {run.cancelRequested ? "Stopping…" : "Stop"}
          </button>
        ) : (
          <span>{sinceLabel(run.startedAt, props.now)}</span>
        )}
      </div>
    </div>
  );
}
