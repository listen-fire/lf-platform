import Link from "next/link";

import type { RouterOutputs } from "@/lib/trpc";

type Numbers = RouterOutputs["views"]["home"]["getDashboard"]["numbers"];

/** Four numbers over the last 24 hours, each a door to the runs behind it. */
export function SummaryRow({ numbers }: { numbers: Numbers }) {
  const cells = [
    { value: numbers.listening, label: "listening", href: "/automations", bad: false },
    { value: numbers.eventsToday, label: "events today", href: "/runs", bad: false },
    { value: numbers.runsToday, label: "runs today", href: "/runs", bad: false },
    { value: numbers.failedToday, label: "failed", href: "/runs?outcome=failed", bad: numbers.failedToday > 0 },
  ];
  return (
    <div className="mb-5 grid grid-cols-2 overflow-hidden rounded-xl border border-line @[680px]:grid-cols-4">
      {cells.map((cell, index) => (
        <Link
          key={cell.label}
          href={cell.href}
          className={`flex flex-col gap-0.5 px-3.5 py-2.5 text-[12.5px] text-dim hover:bg-panel ${
            index % 2 === 1 ? "border-l border-line" : ""
          } ${index >= 2 ? "border-t border-line @[680px]:border-t-0" : ""} ${
            index > 0 ? "@[680px]:border-l @[680px]:border-line" : ""
          }`}
        >
          <b className={`font-display text-[20px] font-semibold leading-tight ${cell.bad ? "text-bad" : "text-ink"}`}>
            {cell.value}
          </b>
          {cell.label}
        </Link>
      ))}
    </div>
  );
}
