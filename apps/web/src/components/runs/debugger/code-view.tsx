"use client";

// One file of a recorded run, read only: every line in full (a long line
// scrolls sideways, never wraps), a margin marking the lines that ran, the
// current line washed, and at each ran line's end what it set. A ran line is
// clicked to go to its last step so far.

import { useEffect, useMemo, useRef, useState } from "react";

import type { ShownValue } from "platform-constants/run_steps";

import { tokenizeDocument } from "@/components/movements/movement-language";

import { hoverValueOf, type ScopeEntries } from "./hover-value";
import { RecordedValueText } from "./recorded-value";

const TOKEN_TONE: Record<string, string> = {
  keyword: "text-violet-700",
  operatorKeyword: "text-violet-700",
  string: "text-amber-700",
  interpolationDelimiter: "text-amber-700",
  comment: "italic text-faint",
  number: "text-blue-700",
  atom: "text-blue-700",
  typeName: "text-teal-700",
  angleBracket: "text-teal-700",
  labelName: "text-teal-700",
};

export interface CodeViewProps {
  name: string;
  text: string | null;
  withheld: "missing" | "no_access" | null;
  lines: Map<number, { step: number; inline: string | null }>;
  current: number | null;
  failed: boolean;
  /** The names in scope at the current step, for a hovered name to show its value. */
  scope: ScopeEntries;
  onGoto(step: number): void;
}

function Withheld(props: CodeViewProps) {
  const ran = [...props.lines].sort(([a], [b]) => a - b);
  return (
    <div className="h-[340px] overflow-auto p-4 text-[13px] @[900px]:h-[620px]">
      <p className="mb-3 text-dim">
        {props.withheld === "no_access" ? `You don't have read access to ${props.name}.` : "This file's text is not kept."}
      </p>
      {ran.length > 0 && <p className="mb-1 text-[12px] text-faint">Lines that ran so far:</p>}
      <div className="font-mono text-[12.5px] [font-variant-ligatures:none]">
        {ran.map(([line, { step, inline }]) => (
          <button
            key={line}
            type="button"
            onClick={() => props.onGoto(step)}
            className={`flex w-full gap-3 rounded px-1 text-left hover:bg-panel ${line === props.current ? (props.failed ? "bg-bad-wash text-bad" : "bg-accent-wash") : ""}`}
          >
            <span className="w-10 text-right text-faint">{line}</span>
            {inline !== null && <span className="italic text-accent-ink">{inline}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CodeView(props: CodeViewProps) {
  const pane = useRef<HTMLDivElement>(null);
  const tokens = useMemo(() => (props.text === null ? [] : tokenizeDocument(props.text)), [props.text]);
  const [hover, setHover] = useState<{ name: string; value: ShownValue; note?: string; left: number; top: number } | null>(null);
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The popover sits against the name, so a short grace lets the pointer cross onto it.
  const cancelLeave = () => {
    if (leaving.current !== null) clearTimeout(leaving.current);
    leaving.current = null;
  };
  useEffect(() => cancelLeave, []);

  useEffect(() => {
    const el = pane.current;
    if (el === null || props.current === null) return;
    const line = el.querySelector<HTMLElement>(`[data-line="${props.current}"]`);
    if (line !== null) el.scrollTop = Math.max(0, line.offsetTop - el.clientHeight / 3);
  }, [props.current, props.text]);

  if (props.text === null) return <Withheld {...props} />;

  return (
    <div
      ref={pane}
      className="relative h-[340px] overflow-auto bg-[#fcfcfd] font-mono text-[12.5px] leading-[1.7] [font-variant-ligatures:none] @[900px]:h-[620px]"
    >
      {tokens.map((lineTokens, index) => {
        const n = index + 1;
        const ran = props.lines.get(n);
        const isCurrent = n === props.current;
        const wash = isCurrent ? (props.failed ? "bg-[#ffe9e9]" : "bg-accent-wash") : "bg-[#fcfcfd]";
        return (
          <div
            key={n}
            data-line={n}
            onClick={ran !== undefined ? () => props.onGoto(ran.step) : undefined}
            className={`flex min-w-max ${isCurrent ? wash : ""} ${ran !== undefined ? "cursor-pointer" : ""}`}
          >
            <span className={`sticky left-0 z-[1] flex ${wash}`}>
              <span className={`w-1 ${ran !== undefined ? "bg-ok/50" : ""}`} />
              <span
                className={`w-11 select-none pr-2.5 text-right ${
                  isCurrent ? (props.failed ? "font-semibold text-bad" : "font-semibold text-accent-ink") : "text-faint"
                }`}
              >
                {isCurrent ? "▶ " : ""}
                {n}
              </span>
            </span>
            <span className="whitespace-pre pr-6">
              {lineTokens.length === 0
                ? " "
                : lineTokens.map((token, i) => {
                    const named = hoverValueOf(props.scope, lineTokens, i);
                    return (
                      <span
                        key={i}
                        className={token.style !== null ? TOKEN_TONE[token.style] ?? "" : ""}
                        onMouseEnter={
                          named === null
                            ? undefined
                            : (event) => {
                                cancelLeave();
                                const box = event.currentTarget.getBoundingClientRect();
                                setHover({ ...named, left: box.left, top: box.bottom });
                              }
                        }
                        onMouseLeave={
                          named === null
                            ? undefined
                            : () => {
                                cancelLeave();
                                leaving.current = setTimeout(() => setHover(null), 150);
                              }
                        }
                      >
                        {token.text}
                      </span>
                    );
                  })}
              {ran?.inline != null && (
                <span
                  className={`ml-3.5 rounded px-1.5 font-mono text-[11.5px] italic ${
                    isCurrent && props.failed ? "bg-red-100 text-bad" : "bg-[#f3f7e6] text-accent-ink"
                  }`}
                >
                  {ran.inline}
                </span>
              )}
            </span>
          </div>
        );
      })}
      {hover !== null && (
        <div
          role="tooltip"
          style={{ left: hover.left, top: hover.top }}
          onMouseEnter={cancelLeave}
          onMouseLeave={() => setHover(null)}
          onClick={(event) => event.stopPropagation()}
          className="fixed z-20 max-h-60 w-max max-w-[420px] overflow-auto rounded-md border border-line bg-white px-2.5 py-1.5 font-mono text-[12px] leading-[1.5] text-ink shadow-md"
        >
          <span className="mb-0.5 block font-sans text-[11.5px] text-dim">{hover.name}</span>
          <RecordedValueText value={hover.value} note={hover.note} />
        </div>
      )}
    </div>
  );
}
