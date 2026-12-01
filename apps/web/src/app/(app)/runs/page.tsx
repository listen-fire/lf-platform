"use client";

// `/runs` — every run the team has had, live and past, newest first and grouped
// by day. Filter by automation and by outcome (the choice lives in the URL, so
// Home's tiles can link here with it set). Stopping a run keeps everything it
// already did; Resume is offered only for a pause the operator can clear.

import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { trpc } from "@/lib/trpc";
import { usePageTitle } from "@/components/page-title";
import { PageBody, PageHeader } from "@/components/ui";
import { RunRow } from "@/components/runs/run-row";
import { RerunButton } from "@/components/runs/rerun-button";
import { groupRunsByDay } from "@/lib/run-time";

const OUTCOMES = [
  { value: "all", label: "All" },
  { value: "failed", label: "Failed" },
  { value: "running", label: "Running" },
] as const;

type Outcome = (typeof OUTCOMES)[number]["value"];

function outcomeOf(value: string | null): Outcome {
  return OUTCOMES.find((o) => o.value === value)?.value ?? "all";
}

export default function RunsPage() {
  usePageTitle("Runs — Listen-Fire");

  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const automationId = params.get("automation") ?? undefined;
  const outcome = outcomeOf(params.get("outcome"));

  const setFilter = (key: "automation" | "outcome", value: string | undefined) => {
    const next = new URLSearchParams(params.toString());
    if (value === undefined || value === "all") next.delete(key);
    else next.set(key, value);
    const query = next.toString();
    router.replace(query === "" ? pathname : `${pathname}?${query}`);
  };

  const utils = trpc.useUtils();
  const { data: movements } = trpc.views.movement.list.useQuery();

  const runs = trpc.views.controlTower.listRunHistory.useInfiniteQuery(
    { automationId, outcome },
    {
      getNextPageParam: (page) => page.nextCursor ?? undefined,
      refetchInterval: (data) =>
        data?.pages.some((p) => p.rows.some((r) => r.outcome === "running" || r.cancelRequested)) ? 5000 : false,
    },
  );
  const rows = useMemo(() => runs.data?.pages.flatMap((p) => p.rows) ?? [], [runs.data]);
  const now = new Date();
  const groups = groupRunsByDay(rows, now);

  const refresh = () => void utils.views.controlTower.listRunHistory.invalidate();
  const stop = trpc.views.controlTower.abortRun.useMutation({ onSettled: refresh });
  const resume = trpc.views.controlTower.resumeRun.useMutation({ onSettled: refresh });
  const busy = stop.isLoading || resume.isLoading;
  const filtered = automationId !== undefined || outcome !== "all";

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Runs" />
      <PageBody width="wide" container>
        <div className="mb-4 flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Automation"
            value={automationId ?? ""}
            onChange={(e) => setFilter("automation", e.target.value === "" ? undefined : e.target.value)}
            className="max-w-full rounded-[9px] border border-line-strong bg-white px-2.5 py-1.5 text-[12.5px] text-ink"
          >
            <option value="">All automations</option>
            {(movements ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <div className="flex overflow-hidden rounded-[9px] border border-line-strong">
            {OUTCOMES.map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => setFilter("outcome", o.value)}
                className={`border-l border-line-strong px-3 py-1.5 text-[12.5px] first:border-l-0 ${
                  outcome === o.value ? "bg-ink text-white" : "text-dim hover:bg-gray-50"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        {runs.isLoading ? (
          <div className="text-[13px] text-faint">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line-strong px-6 py-10 text-center text-[13px] text-dim">
            {filtered ? "No runs match." : "No runs yet."}
          </div>
        ) : (
          <>
            {groups.map((group) => (
              <section key={group.label}>
                <div className="mb-1.5 mt-4 text-[12px] font-medium text-faint first:mt-0">{group.label}</div>
                <div className="overflow-hidden rounded-xl border border-line">
                  {group.rows.map((run) => (
                    <RunRow
                      key={run.runId}
                      run={run}
                      now={now}
                      busy={busy}
                      onStop={() => stop.mutate({ runId: run.runId })}
                      onResume={() => resume.mutate({ runId: run.runId })}
                      rerun={run.rerunnable ? <RerunButton runId={run.runId} prominent={run.outcome === "failed"} /> : undefined}
                    />
                  ))}
                </div>
              </section>
            ))}
            {runs.hasNextPage && (
              <button
                type="button"
                onClick={() => void runs.fetchNextPage()}
                disabled={runs.isFetchingNextPage}
                className="mt-4 rounded-[9px] border border-line-strong bg-white px-3 py-1.5 text-[12.5px] text-ink hover:bg-gray-50 disabled:opacity-50"
              >
                {runs.isFetchingNextPage ? "Loading…" : "Load more"}
              </button>
            )}
          </>
        )}
      </PageBody>
    </div>
  );
}
