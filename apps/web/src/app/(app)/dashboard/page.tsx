"use client";

/**
 * `/dashboard` — Home: four numbers over the last 24 hours, the runs that failed,
 * and every automation with what it listens for and how its day went. The
 * platform is built into from Claude over MCP, so Home is not a place to start
 * anything; it says what is happening and what needs a look.
 */

import Link from "next/link";

import { trpc } from "@/lib/trpc";
import { usePageTitle } from "@/components/page-title";
import { PageBody, PageHeader } from "@/components/ui";
import { SummaryRow } from "@/components/home/summary-row";
import { FailedCard } from "@/components/home/failed-card";
import { RerunButton } from "@/components/runs/rerun-button";
import { AutomationRow, AutomationsHeader } from "@/components/home/automation-row";

const HEADING = "mb-2 font-display text-[13px] font-semibold text-dim";

export default function DashboardPage() {
  usePageTitle("Home — Listen-Fire");

  const { data, isLoading } = trpc.views.home.getDashboard.useQuery(undefined, { refetchInterval: 30_000 });
  const now = new Date();

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Home" />
      <PageBody width="wide" container>
        {isLoading || data === undefined ? (
          <div className="text-[13px] text-faint">Loading…</div>
        ) : data.automations.length === 0 && data.failed.length === 0 ? (
          <div className="text-[13px] text-dim">No automations yet.</div>
        ) : (
          <>
            <SummaryRow numbers={data.numbers} />
            {data.failed.length > 0 && (
              <section>
                <h3 className={HEADING}>Failed</h3>
                {data.failed.map((run) => (
                  <FailedCard key={run.runId} run={run} now={now} rerun={run.rerunnable ? <RerunButton runId={run.runId} prominent /> : undefined} />
                ))}
                {data.failedMore > 0 && (
                  <Link href="/runs?outcome=failed" className="mb-5 block text-[12.5px] text-dim hover:underline">
                    + {data.failedMore} more
                  </Link>
                )}
                <div className="mb-5" />
              </section>
            )}
            <h3 className={HEADING}>Automations</h3>
            <div className="overflow-hidden rounded-xl border border-line">
              <AutomationsHeader />
              {data.automations.map((automation) => (
                <AutomationRow key={automation.id} automation={automation} now={now} />
              ))}
            </div>
          </>
        )}
      </PageBody>
    </div>
  );
}
