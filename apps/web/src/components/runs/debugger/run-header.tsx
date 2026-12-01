"use client";

// A run page's header: where the run sits, how it came out, the facts the Runs
// row shows, and Re-run (prominent on a failed run).

import Link from "next/link";

import type { RouterOutputs } from "@/lib/trpc";
import { formatRunCostUsd } from "@/lib/run-cost";
import { durationLabel, sinceLabel } from "@/lib/run-time";
import { RerunButton } from "@/components/runs/rerun-button";

export type RunPageData = RouterOutputs["views"]["controlTower"]["runPage"];
type Run = RunPageData["run"];

const PILLS: Record<Run["outcome"], { label: string; tone: string }> = {
  running: { label: "Running", tone: "bg-live-wash text-live" },
  paused: { label: "Paused", tone: "bg-accent-wash text-accent-ink" },
  succeeded: { label: "Succeeded", tone: "bg-ok-wash text-ok" },
  partial: { label: "Partial", tone: "bg-accent-wash text-accent-ink" },
  failed: { label: "Failed", tone: "bg-red-100 text-bad" },
};

export function runTimeLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function RunHeader(props: { run: Run; ranVersion: number | null; now: Date }) {
  const { run } = props;
  const pill = PILLS[run.outcome];
  const meta = [
    sinceLabel(run.startedAt, props.now),
    durationLabel(run.durationMs),
    formatRunCostUsd(run.costMicrodollars),
    props.ranVersion !== null ? `version ${props.ranVersion}` : "",
    run.firedBy,
  ]
    .filter((part) => part !== "" && part !== "—")
    .join(" · ");
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3 @[900px]:px-6">
      <span className="text-[13px] text-faint">
        <Link href="/runs" className="hover:underline">
          Runs
        </Link>{" "}
        /{" "}
        {run.automationId !== null ? (
          <Link href={`/movements/${run.automationId}`} className="hover:underline">
            {run.automationName}
          </Link>
        ) : (
          run.automationName
        )}{" "}
        / <b className="font-display text-[17px] font-semibold text-ink">{runTimeLabel(run.startedAt)} run</b>
      </span>
      <span className={`rounded-full px-2 py-0.5 text-[11.5px] font-medium ${pill.tone}`}>{pill.label}</span>
      <span className="text-[12.5px] text-dim">{meta}</span>
      <span className="flex-1" />
      {run.rerunnable && <RerunButton runId={run.runId} prominent={run.outcome === "failed"} />}
    </div>
  );
}
