"use client";

import { AlertTriangle } from "lucide-react";
import type { DiagramProblem, DiagramValidity } from "./view";

/**
 * The honesty banners. Every mount of the diagram shows the program's
 * standing, so they travel with the diagram rather than with any one page: a
 * picture of a broken program that doesn't say it's broken is the one failure
 * this view exists to avoid.
 */
export function ValidityNotice({ validity }: { validity: DiagramValidity }) {
  switch (validity) {
    case "valid":
      return null;
    case "unverified":
      return (
        <Banner tone="warn" title="Some of this hasn’t been double-checked">
          We couldn’t reach one of the connected systems, so parts of this picture
          are what the script says rather than what we confirmed.
        </Banner>
      );
    case "invalid":
      // The problems are listed beside this pane in the script's own words;
      // the diagram doesn't repeat them.
      return (
        <Banner tone="stop" title="This isn’t working right now">
          The script has problems, so this is what it’s trying to do — not what’s
          happening.
        </Banner>
      );
    default:
      return unhandled(validity);
  }
}

export function Problems({ problems }: { problems: DiagramProblem[] }) {
  const shown = problems.filter((problem) => problem.severity !== "info").slice(0, 5);
  if (shown.length === 0) return null;
  return (
    <ul className="lf-diagram__problems">
      {shown.map((problem, index) => (
        <li key={index}>
          <span className="lf-diagram__line">line {problem.span.start.line}</span>
          {problem.message}
        </li>
      ))}
    </ul>
  );
}

export function Banner({ tone, title, children }: { tone: "warn" | "stop"; title: string; children: React.ReactNode }) {
  return (
    <div className={`lf-diagram__banner lf-diagram__banner--${tone}`} role={tone === "stop" ? "alert" : "status"}>
      <div className="lf-diagram__banner-title">
        <AlertTriangle size={14} aria-hidden />
        {title}
      </div>
      <p>{children}</p>
    </div>
  );
}

function unhandled(value: never): never {
  throw new Error(`unhandled case: ${JSON.stringify(value)}`);
}
