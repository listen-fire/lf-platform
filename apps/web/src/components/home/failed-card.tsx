"use client";

import Link from "next/link";

import type { RouterOutputs } from "@/lib/trpc";
import { sinceLabel } from "@/lib/run-time";

export type FailedCardRun = RouterOutputs["views"]["home"]["getDashboard"]["failed"][number];

function wrote(count: number): string {
  if (count === 0) return "no records written before it stopped";
  return `${count} ${count === 1 ? "record" : "records"} written before it stopped`;
}

/** A failed run and why, with the way to open it. */
export function FailedCard({ run, now, rerun }: { run: FailedCardRun; now: Date; rerun?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-xl border border-bad-line bg-bad-wash px-3.5 py-3">
      <div className="min-w-0 flex-[1_1_260px]">
        <div className="text-[14px] font-semibold text-ink">{run.automationName}</div>
        <div className="mt-0.5 text-[13px] text-dim">
          {sinceLabel(run.failedAt, now)} · {run.firedBy} · {wrote(run.writesLanded)}
        </div>
        {run.failureReason && (
          <div className="mt-1 break-words font-mono text-[12px] leading-snug text-red-800 [overflow-wrap:anywhere]">
            {run.failureReason}
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <Link
          href={run.automationId ? `/runs?automation=${run.automationId}` : "/runs?outcome=failed"}
          className="whitespace-nowrap rounded-[9px] border border-line-strong bg-white px-3 py-1.5 text-[13px] font-medium text-ink hover:bg-gray-50"
        >
          Open
        </Link>
        {rerun}
      </div>
    </div>
  );
}
