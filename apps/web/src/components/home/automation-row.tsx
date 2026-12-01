import Link from "next/link";

import type { RouterOutputs } from "@/lib/trpc";
import { ListenerLine } from "@/components/listen/listener-line";
import { sinceLabel } from "@/lib/run-time";

export type AutomationRowData = RouterOutputs["views"]["home"]["getDashboard"]["automations"][number];

const COLUMNS = "@[680px]:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_180px_70px]";

export function AutomationsHeader() {
  return (
    <div
      className={`hidden gap-4 bg-panel px-4 py-2 text-[11.5px] uppercase tracking-wider text-faint @[680px]:grid ${COLUMNS}`}
    >
      <div>Automation</div>
      <div>Listens for</div>
      <div>Runs, last 24h</div>
      <div className="text-right">Last run</div>
    </div>
  );
}

function Bars({ hours }: { hours: AutomationRowData["hours"] }) {
  const peak = Math.max(1, ...hours.map((h) => h.total));
  return (
    <>
      {hours.map((hour, index) => (
        <span
          key={index}
          className={`flex-1 rounded-sm ${hour.total === 0 ? "bg-line" : hour.failed > 0 ? "bg-bad" : "bg-ok/70"}`}
          style={{ height: hour.total === 0 ? 4 : 9 + Math.round((14 * hour.total) / peak) }}
        />
      ))}
    </>
  );
}

/** Card when narrow, four columns at `@[680px]`: name, what it listens for, 24 hourly bars, when it last ran. */
export function AutomationRow({ automation, now }: { automation: AutomationRowData; now: Date }) {
  return (
    <div
      className={`grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 border-t border-line px-4 py-3 first:border-t-0 @[680px]:gap-4 ${COLUMNS}`}
    >
      <Link
        href={`/movements/${automation.id}`}
        className="col-start-1 row-start-1 min-w-0 break-words text-[14px] font-semibold text-ink hover:underline @[680px]:col-auto @[680px]:row-auto"
      >
        {automation.name}
      </Link>
      <div className="col-span-2 row-start-2 flex flex-col gap-1 @[680px]:col-auto @[680px]:row-auto">
        {automation.listeners.map((listener, index) => (
          <ListenerLine key={index} {...listener} />
        ))}
      </div>
      <Link
        href={`/runs?automation=${automation.id}`}
        aria-label={`${automation.name}: runs in the last 24 hours`}
        className="col-span-2 row-start-3 flex h-6 items-end gap-0.5 @[680px]:col-auto @[680px]:row-auto"
      >
        <Bars hours={automation.hours} />
      </Link>
      <div
        className={`col-start-2 row-start-1 text-right text-[12.5px] @[680px]:col-auto @[680px]:row-auto ${
          automation.lastRunFailed ? "text-bad" : "text-dim"
        }`}
      >
        {automation.lastRunAt === null ? "never" : sinceLabel(automation.lastRunAt, now)}
      </div>
    </div>
  );
}
