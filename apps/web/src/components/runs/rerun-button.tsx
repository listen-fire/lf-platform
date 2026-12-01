"use client";

import { useState } from "react";

import Link from "next/link";

import { trpc } from "@/lib/trpc";
import { sinceLabel } from "@/lib/run-time";

// Records a re-run sends again as messages people read, keyed adapter:RecordType (as the api names them).
const SENT_RECORDS: Record<string, string> = { "slack:Message": "Slack message", "email:Email": "email" };

function sentSummary(landed: { target: string }[]): string {
  const counts = new Map<string, number>();
  for (const write of landed) {
    const noun = SENT_RECORDS[write.target];
    if (noun !== undefined) counts.set(noun, (counts.get(noun) ?? 0) + 1);
  }
  return [...counts].map(([noun, count]) => `${count} ${noun}${count === 1 ? "" : "s"}`).join(", ");
}

/**
 * Run a finished run's stored event again, behind a confirmation that says which
 * version it will run and what the run already landed. A refusal is shown in
 * the words the server gave, and nothing runs.
 */
export function RerunButton(props: { runId: string; prominent?: boolean; onDone?(runIds: string[]): void }) {
  const [open, setOpen] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const utils = trpc.useUtils();

  const preview = trpc.views.controlTower.rerunPreview.useQuery({ runId: props.runId }, { enabled: open, refetchOnWindowFocus: false });
  const rerun = trpc.views.controlTower.rerun.useMutation({
    onSuccess: (result) => {
      if (!result.ok) {
        setRefusal(result.refusal);
        return;
      }
      setOpen(false);
      void utils.views.controlTower.listRunHistory.invalidate();
      void utils.views.home.getDashboard.invalidate();
      props.onDone?.(result.runIds);
    },
    onError: (error) => setRefusal(error.message),
  });

  const close = () => {
    setOpen(false);
    setRefusal(null);
  };
  const data = preview.data;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`whitespace-nowrap rounded-[7px] border px-2.5 py-1 text-[12px] ${
          props.prominent ? "border-accent bg-accent font-semibold text-ink" : "border-line-strong bg-white text-ink hover:bg-gray-50"
        }`}
      >
        Re-run
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" role="dialog" aria-modal="true" aria-label="Re-run">
          <div className="max-h-full w-full max-w-md overflow-y-auto whitespace-normal rounded-xl bg-white p-5 text-left shadow-xl">
            {preview.isLoading || data === undefined ? (
              <div className="text-[13px] text-faint">Loading…</div>
            ) : !data.ok ? (
              <p className="text-[13px] text-ink" data-testid="rerun-refusal">
                {data.refusal}
              </p>
            ) : (
              <>
                <h2 className="font-display text-[15px] font-semibold text-ink">Run {data.automationName} again?</h2>
                <p className="mt-1 text-[13px] text-dim">
                  {data.willRunVersion === null ? "It runs the current version." : `It runs version ${data.willRunVersion}`}
                  {data.ranVersion !== null && data.willRunVersion !== null && data.ranVersion !== data.willRunVersion
                    ? ` (it ran on version ${data.ranVersion}).`
                    : data.willRunVersion !== null
                      ? "."
                      : ""}
                </p>
                <h3 className="mt-3 text-[12px] font-semibold text-dim">Already landed by this run</h3>
                {data.landed.length === 0 ? (
                  <p className="mt-1 text-[13px] text-ink">Nothing landed.</p>
                ) : (
                  <ul className="mt-1 space-y-0.5 text-[12.5px] text-ink">
                    {data.landed.map((write, index) => (
                      <li key={index} className="break-words font-mono text-[11.5px] [overflow-wrap:anywhere]">
                        {write.target} {write.action}
                        {write.externalId !== null && <> {write.externalId}</>}
                      </li>
                    ))}
                  </ul>
                )}
                {data.landed.length > 0 && data.fillsOnly && (
                  <p className="mt-1 text-[12.5px] text-dim" data-testid="rerun-fills-only">
                    These only fill empty fields, so writing them again changes nothing.
                  </p>
                )}
                {data.sameRecords.length > 0 && (
                  <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900" data-testid="rerun-same-records">
                    Another run wrote the same {data.sameRecords.reduce((sum, run) => sum + run.sharedRecords, 0)} records within the hour:{" "}
                    {data.sameRecords.map((run, index) => (
                      <span key={run.runId}>
                        {index > 0 && ", "}
                        <Link href={`/runs/${run.runId}`} className="underline">
                          {run.automationName}
                        </Link>{" "}
                        ({sinceLabel(run.at, new Date())})
                      </span>
                    ))}
                    . A re-run repeats every step that landed here, including messages sent.
                    {sentSummary(data.landed) !== "" && <> This run sent {sentSummary(data.landed)}.</>}
                  </div>
                )}
                {!data.recordsKept && (
                  <p className="mt-3 text-[12.5px] text-amber-900" data-testid="rerun-records-not-kept">
                    Writes by other runs from around then are no longer kept.
                  </p>
                )}
                {refusal !== null && (
                  <p className="mt-3 rounded-lg bg-bad-wash px-3 py-2 text-[13px] text-red-800" data-testid="rerun-refusal">
                    {refusal}
                  </p>
                )}
              </>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={close} className="rounded-[9px] border border-line-strong bg-white px-3 py-1.5 text-[13px] text-ink hover:bg-gray-50">
                {data !== undefined && !data.ok ? "Close" : "Cancel"}
              </button>
              {data?.ok === true && (
                <button
                  type="button"
                  disabled={rerun.isLoading}
                  onClick={() => {
                    setRefusal(null);
                    rerun.mutate({ runId: props.runId });
                  }}
                  className="rounded-[9px] border border-accent bg-accent px-3 py-1.5 text-[13px] font-semibold text-ink disabled:opacity-50"
                >
                  {rerun.isLoading ? "Starting…" : "Re-run"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
