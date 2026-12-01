"use client";

// A run recorded before step recording, or by an engine that took no recording
// option, as a summary of what it stored: the incoming event, what the run
// decided (its trace, in words), what the AI read out, the records it wrote,
// and anything that went wrong. Ported from the automation page's old
// expanded run row.

import { useState } from "react";

import type { RouterOutputs } from "@/lib/trpc";

import { RunHeader } from "./debugger/run-header";

export type SummaryPage = Extract<RouterOutputs["views"]["controlTower"]["runPage"], { kind: "summary" }>;

const TRACE_KINDS: ReadonlySet<string> = new Set(["field_miss", "extraction", "plugin", "read", "chunks", "ai", "gate", "block"]);

/** A stored trace entry of a kind this summary describes. */
export function isTraceEntry(entry: unknown): entry is TraceEntry {
  return typeof entry === "object" && entry !== null && "kind" in entry && typeof entry.kind === "string" && TRACE_KINDS.has(entry.kind);
}

type TraceEntry =
  | { kind: "field_miss"; binding: string; field: string; available?: string[] }
  | {
      kind: "extraction";
      node?: string;
      inputChars: number;
      skipped?: "empty_source" | "no_enrichment";
      /** What each lookup this reading waited on did — including one whose
       *  result went over the side with a reading that failed ("dropped"). */
      plugins?: Array<{ plugin: string; outcome: "skipped" | "empty" | "dropped" }>;
      /** The reading came back in a shape the automation doesn't describe,
       *  twice. Without `fallback`, the run stopped here. */
      failed?: "invalid_reply";
      /** Present with `failed` when the run carried on: the reading was
       *  refining one thing that had already been read, so it keeps what it
       *  had and this reading's own fields stay empty. */
      fallback?: "kept_previous_stage";
      /** Present when the reading had to be asked for a second time. */
      retried?: string[];
      /** The answer was too long to finish in one go, so it was asked to
       *  carry on from where it stopped. What it never reached — the items at
       *  the end of what it read — is simply not there, and nothing else in
       *  the run says so. */
      continued?: true;
      continuations?: number;
      /** Kept only when something went wrong: the keys the reading came
       *  back under, and the head of it. */
      reply?: { why: string[]; keys: string[]; sample: string };
      emissions: Record<string, number>;
      empty?: Record<string, number>;
      /** How many were thrown away for carrying no values. Runs recorded
       *  before this was counted separately only have `empty`. */
      dropped?: Record<string, number>;
      /** What was read out, by the name the automation gave it. A `null`
       *  value means the field came back with nothing — the case this
       *  view exists to make obvious. */
      entities?: Record<string, Array<{ fields: Record<string, string | null> }>>;
      /** Per name, how many more were read out than are listed above. */
      truncatedCount?: Record<string, number>;
    }
  | {
      kind: "plugin";
      plugin: string;
      /** Which record it ran on. Missing when it was called on its own rather
       *  than as a step of a read-out — there is no record then. */
      node?: string;
      url?: string;
      durationMs: number;
      chars?: number;
      fields?: string[];
      /** Set when it didn't run: the argument that had nothing in it. */
      skippedParam?: string;
      /** What the call handed back, when it was called on its own. `absent`
       *  means it ran and came back with nothing — the reason everything after
       *  it may look like it did nothing. */
      returned?: "value" | "absent";
    }
  /** One file read into text. Either it says how much text came back, or it
   *  says why none did — the reason the automation itself can't say, because
   *  a value that isn't there carries no reason. */
  | {
      kind: "read";
      name?: string;
      contentType?: string;
      chars?: number;
      unreadable?: "unsupported_type" | "bytes_unavailable" | "extraction_failed" | "no_text";
      detail?: string;
    }
  /** One long text cut into pieces. How many, and how big — the text itself
   *  is already in the run; what a reader wants here is whether it came out as
   *  one piece or four hundred. */
  | {
      kind: "chunks";
      pieces: number;
      sizes: number[];
      unit: "chars";
      /** How the pieces were sized: by characters, or by how many records
       *  each one is expected to hold. Runs recorded before the second way
       *  existed carry neither this nor the expectations below. */
      mode?: "size" | "entities";
      expectedEntities?: number[];
    }
  | { kind: "ai"; prompt?: string; hasValue: boolean }
  | { kind: "gate"; outcome: boolean }
  | { kind: "block"; root: string; positions: number };

/** Warnings explain a quiet run; informational entries narrate it. */
export function traceSeverity(entry: TraceEntry): "warn" | "info" {
  if (entry.kind === "field_miss") return "warn";
  if (entry.kind === "read") return entry.unreadable ? "warn" : "info";
  // A text that cut into no pieces is the reason everything after it was
  // quiet, so it reads as one.
  if (entry.kind === "chunks") return entry.pieces === 0 ? "warn" : "info";
  // Nothing came back: the reason the next step had nothing to work with.
  if (entry.kind === "plugin") {
    return entry.skippedParam || entry.returned === "absent" ? "warn" : "info";
  }
  if (entry.kind === "extraction") {
    // Not reading again for want of anything new is the engine working, not a
    // problem — the lookup that found nothing warns on its own line.
    if (entry.skipped === "no_enrichment") return "info";
    // An answer that ran out of room is missing whatever it never reached,
    // and the run looks entirely clean otherwise — this line is the only
    // place that fact exists.
    if (entry.continued) return "warn";
    if (entry.skipped || entry.failed || entry.retried) return "warn";
    const discarded = entry.dropped ?? entry.empty;
    if (discarded && Object.keys(discarded).length > 0) return "warn";
  }
  return "info";
}

export function describeTraceEntry(entry: TraceEntry): string {
  switch (entry.kind) {
    case "field_miss":
      return entry.available !== undefined
        ? `Read ${entry.binding}.${entry.field}, but this event has no “${entry.field}” — it carries: ${entry.available.join(", ")}`
        : `Read ${entry.binding}.${entry.field}, but this event has no “${entry.field}”.`;
    case "extraction": {
      if (entry.skipped === "empty_source") {
        return "Extraction skipped — its source text was empty.";
      }
      if (entry.skipped === "no_enrichment") {
        const lookups = entry.plugins?.map((p) => p.plugin).join(", ");
        return `Didn’t read ${prettyAlias(entry.node ?? "")} again — ${lookups ? `${lookups} found` : "the lookups found"} nothing new for it.`;
      }
      if (entry.failed === "invalid_reply") {
        const under = entry.reply?.keys.length
          ? ` It answered under ${entry.reply.keys.join(", ")} instead.`
          : "";
        const kept =
          entry.fallback === "kept_previous_stage"
            ? " Kept what had already been read for it and carried on."
            : "";
        return `Reading ${prettyAlias(entry.node ?? "")} came back in a shape this automation doesn’t describe, twice.${under}${kept}`;
      }
      const yields = Object.entries(entry.emissions)
        .filter(([name]) => name !== "extract result")
        .map(([name, count]) => {
          const discarded = entry.dropped?.[name] ?? entry.empty?.[name];
          return discarded
            ? `${name}: ${count} (${discarded} with no values — dropped)`
            : `${name}: ${count}`;
        })
        .join(", ");
      const askedAgain = entry.retried ? " — asked again after an unusable answer" : "";
      const times = entry.continuations ?? 1;
      const ranOn = entry.continued
        ? ` The answer ran past its output ceiling and was continued ${times} time${times === 1 ? "" : "s"}; items near the end of the input may be missing — cut the input into pieces.`
        : "";
      return `Extraction over ${entry.inputChars.toLocaleString()} characters${yields ? ` → ${yields}` : ""}${askedAgain}${ranOn}`;
    }
    case "plugin": {
      if (entry.skippedParam && entry.node) {
        return `${entry.plugin} didn’t run on ${prettyAlias(entry.node)} — its “${entry.skippedParam}” was empty.`;
      }
      const took =
        entry.durationMs >= 1000 ? ` in ${Math.round(entry.durationMs / 1000)}s` : "";
      const got = entry.chars
        ? `, ${entry.chars.toLocaleString()} characters back`
        : entry.fields?.length
          ? `, added ${entry.fields.join(", ")}`
          : entry.returned === "absent"
            ? ", nothing back"
            : "";
      const on = entry.node ? ` on ${prettyAlias(entry.node)}` : "";
      return `${entry.plugin} ran${on}${entry.url ? ` (${entry.url})` : ""}${took}${got}`;
    }
    case "read": {
      const named = entry.name ? `“${entry.name}”` : "a file";
      if (!entry.unreadable) {
        return `Read ${named} — ${(entry.chars ?? 0).toLocaleString()} characters of text.`;
      }
      const why = {
        unsupported_type: `nothing here reads ${entry.contentType ?? "that kind of file"}`,
        bytes_unavailable: "the file itself couldn’t be fetched",
        extraction_failed: "reading it failed",
        no_text: "there is no text in it",
      }[entry.unreadable];
      return `Couldn’t read ${named} — ${why}.${entry.detail ? ` (${entry.detail})` : ""}`;
    }
    case "chunks": {
      if (entry.pieces === 0) return "Nothing to cut into pieces — the text was empty.";
      const piece = entry.pieces === 1 ? "piece" : "pieces";
      const count = `Cut into ${entry.pieces.toLocaleString()} ${piece}`;
      // Cut by expected records, the pieces are deliberately uneven, so their
      // lengths explain nothing on their own — what they were cut ON does.
      if (entry.mode === "entities" && entry.expectedEntities?.length) {
        const most = Math.max(...entry.expectedEntities);
        return `${count}, each expected to hold up to ${most.toLocaleString()} record${most === 1 ? "" : "s"}.`;
      }
      const longest = Math.max(...entry.sizes);
      return `${count} of up to ${longest.toLocaleString()} characters.`;
    }
    case "ai": {
      const prompt = entry.prompt === undefined ? "" : entry.prompt.length > 80 ? `${entry.prompt.slice(0, 80)}…` : entry.prompt;
      const asked = prompt === "" ? "The AI" : `AI(“${prompt}”)`;
      return entry.hasValue ? `${asked} produced a value` : `${asked} decided nothing applies (no value)`;
    }
    case "gate":
      return entry.outcome
        ? "A condition matched — its block ran."
        : "A condition didn’t match — its block was skipped.";
    case "block":
      return `${entry.root} ran over ${entry.positions} item${entry.positions === 1 ? "" : "s"}`;
  }
}

/** The extract's own root has no author-given name — say what it is. */
function prettyAlias(name: string): string {
  return name === "extract result" ? "Overall" : name;
}

/** One line of the run's account of itself. An extraction line that
 *  captured what it read opens up into the values, so a field that came
 *  back empty is visible here instead of only in the database. */
function TraceLine({ entry }: { entry: TraceEntry }) {
  const [open, setOpen] = useState(false);
  const warn = traceSeverity(entry) === "warn";
  const tone = warn ? "text-amber-700" : "text-dim";
  const detail =
    entry.kind === "extraction" &&
    entry.entities &&
    Object.keys(entry.entities).length > 0
      ? { entities: entry.entities, truncated: entry.truncatedCount }
      : undefined;

  if (!detail) {
    return (
      <li className={`text-[12px] leading-relaxed ${tone}`}>
        {warn ? "⚠ " : ""}
        {describeTraceEntry(entry)}
      </li>
    );
  }

  return (
    <li className="text-[12px] leading-relaxed">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={`flex w-full items-start gap-1 text-left ${tone} hover:underline`}
      >
        <span className="shrink-0 text-faint">{open ? "▾" : "▸"}</span>
        <span>
          {warn ? "⚠ " : ""}
          {describeTraceEntry(entry)}
        </span>
      </button>
      {open && (
        <ExtractedEntities
          entities={detail.entities}
          truncated={detail.truncated}
        />
      )}
    </li>
  );
}

function ExtractedEntities({
  entities,
  truncated,
}: {
  entities: Record<string, Array<{ fields: Record<string, string | null> }>>;
  truncated?: Record<string, number>;
}) {
  return (
    <div className="mt-1.5 space-y-2 border-l-2 border-line pl-2.5">
      {Object.entries(entities).map(([name, list]) => (
        <div key={name}>
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-faint">
            {prettyAlias(name)}
          </div>
          <div className="space-y-1.5">
            {list.map((entity, i) => (
              <dl
                key={i}
                className="grid grid-cols-[minmax(0,9rem)_1fr] gap-x-3 gap-y-0.5 rounded border border-line bg-panel px-2 py-1.5"
              >
                {Object.entries(entity.fields).map(([field, value]) => (
                  <div key={field} className="contents">
                    <dt className="text-[11px] text-dim [overflow-wrap:anywhere]">
                      {field}
                    </dt>
                    <dd
                      className={`min-w-0 text-[11px] [overflow-wrap:anywhere] ${
                        value === null
                          ? "italic text-faint"
                          : "text-ink"
                      }`}
                    >
                      {value === null ? "nothing found" : value}
                    </dd>
                  </div>
                ))}
              </dl>
            ))}
          </div>
          {truncated?.[name] ? (
            <div className="mt-1 text-[10px] text-faint">
              {truncated[name]} more not shown here.
            </div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function renderValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (Array.isArray(value)) return value.map((v) => renderValue(v)).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** "slack:message" → "Message". */
export function prettyTarget(target: string): string {
  const tail = target.includes(":") ? target.slice(target.indexOf(":") + 1) : target;
  return tail.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

const ACTION_TAG: Record<string, { label: string; tone: string }> = {
  create: { label: "Created", tone: "bg-ok-wash text-ok" },
  update: { label: "Updated", tone: "bg-live-wash text-live" },
  attach: { label: "Attached", tone: "bg-live-wash text-live" },
  noop: { label: "Unchanged", tone: "bg-panel text-dim" },
  match: { label: "Found", tone: "bg-panel text-dim" },
  link: { label: "Linked", tone: "bg-live-wash text-live" },
  unlink: { label: "Unlinked", tone: "bg-live-wash text-live" },
  delete: { label: "Deleted", tone: "bg-red-100 text-bad" },
};

function Card(props: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-white px-3.5 py-3">
      <h2 className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[.05em] text-dim">{props.title}</h2>
      {props.children}
    </section>
  );
}

export function RunSummary(props: { page: SummaryPage; now: Date }) {
  const { page } = props;
  const trace = page.trace.filter(isTraceEntry);
  const event = page.event === null ? [] : Object.entries(page.event);
  return (
    <div className="@container">
      <RunHeader run={page.run} ranVersion={page.ranVersion} now={props.now} />
      <div className="mx-3 mt-3 space-y-3 @[900px]:mx-6">
        <p className="text-[12.5px] text-dim">This run was recorded before runs kept their steps, so it shows what it stored.</p>
        {page.run.failureReason !== null && (
          <div className="rounded-xl border border-bad-line bg-bad-wash px-3.5 py-2.5 font-mono text-[12px] text-red-800 [overflow-wrap:anywhere]">
            {page.run.failureReason}
          </div>
        )}
        {event.length > 0 && (
          <Card title="The event">
            <dl className="grid grid-cols-[minmax(0,9rem)_1fr] gap-x-3 gap-y-0.5">
              {event.map(([field, value]) => (
                <div key={field} className="contents">
                  <dt className="text-[12px] text-dim [overflow-wrap:anywhere]">{field}</dt>
                  <dd className="min-w-0 font-mono text-[12px] [overflow-wrap:anywhere]">{renderValue(value)}</dd>
                </div>
              ))}
            </dl>
          </Card>
        )}
        {trace.length > 0 && (
          <Card title="What happened">
            <ul className="space-y-0.5">
              {trace.map((entry, i) => (
                <TraceLine key={i} entry={entry} />
              ))}
            </ul>
          </Card>
        )}
        {page.writes.length === 0 && trace.length === 0 && page.errors.length === 0 && page.run.failureReason === null && (
          <p className="text-[12.5px] text-dim">This run made no changes.</p>
        )}
        {page.writes.map((write, i) => {
          const fields = Object.entries(write.values);
          const tag = ACTION_TAG[write.action] ?? { label: write.action, tone: "bg-panel text-dim" };
          return (
            <Card key={`${write.binding}-${i}`} title="Write">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className={`rounded-[5px] px-1.5 py-px text-[11px] font-medium ${tag.tone}`}>{tag.label}</span>
                <span className="text-[13px] font-medium">{prettyTarget(write.target)}</span>
                {write.externalId !== undefined && <span className="font-mono text-[11.5px] text-faint">{write.externalId}</span>}
                {!write.committed && write.action !== "match" && (
                  <span className="rounded-[5px] bg-accent-wash px-1.5 py-px text-[11px] font-medium text-accent-ink">Rehearsed</span>
                )}
              </div>
              {fields.length === 0 ? (
                <p className="text-[12px] text-faint">{write.action === "match" ? "Nothing written: the run looked this record up." : "No fields written."}</p>
              ) : (
                <dl className="grid grid-cols-[minmax(0,9rem)_1fr] gap-x-3 gap-y-0.5">
                  {fields.map(([field, value]) => (
                    <div key={field} className="contents">
                      <dt className="text-[12px] text-dim [overflow-wrap:anywhere]">{field}</dt>
                      <dd className="min-w-0 font-mono text-[12px] [overflow-wrap:anywhere]">{renderValue(value)}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </Card>
          );
        })}
        {page.errors.length > 0 && (
          <Card title="Heads up">
            <ul className="space-y-0.5">
              {page.errors.map((message, i) => (
                <li key={i} className="text-[12px] text-amber-700">
                  {message}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
