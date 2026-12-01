"use client";

// `/runs/<id>` — one run on its own page. A recorded run opens as a debugger;
// a run recorded before step recording opens as a summary of what it stored.
// A run still going refetches every 5 seconds.

import { useParams } from "next/navigation";

import { trpc } from "@/lib/trpc";
import { usePageTitle } from "@/components/page-title";
import { RunDebugger } from "@/components/runs/debugger/run-debugger";
import { RunHeader } from "@/components/runs/debugger/run-header";

export default function RunPage() {
  const params = useParams<{ runId: string }>();
  const page = trpc.views.controlTower.runPage.useQuery(
    { runId: params.runId },
    { refetchInterval: (data) => (data?.run.outcome === "running" ? 5000 : false), retry: false },
  );
  usePageTitle(page.data !== undefined ? `${page.data.run.automationName} run — Listen-Fire` : "Run — Listen-Fire");
  const now = new Date();

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1320px] pb-8">
        {page.isLoading && <p className="px-6 pt-8 text-[13px] text-dim">Loading the run…</p>}
        {page.error !== null && <p className="px-6 pt-8 text-[13px] text-dim">Run not found.</p>}
        {page.data?.kind === "debugger" && <RunDebugger page={page.data} now={now} />}
        {page.data?.kind === "summary" && (
          <div className="@container">
            <RunHeader run={page.data.run} ranVersion={page.data.ranVersion} now={now} />
          </div>
        )}
      </div>
    </div>
  );
}
