import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { RecordedValueText, cutWords, previewOf } from "../recorded-value";
import { leftOutNotice, valuesNotice } from "../run-debugger";
import { buildDebugSteps, scopeAt } from "platform-constants/run_steps";
import { ThisStep, WritesSoFar, recordLabel } from "../panels";

const html = (value: Parameters<typeof RecordedValueText>[0]["value"]) => renderToStaticMarkup(createElement(RecordedValueText, { value }));

describe("RecordedValueText", () => {
  it("says a missing value was not kept", () => {
    expect(html(null)).toContain("values not kept");
  });

  it("says the run's value limit ran out, apart from a value not kept", () => {
    const leftOut = html({ leftOut: "value_limit" });
    expect(leftOut).toContain("the run&#x27;s value limit ran out before this step");
    expect(leftOut).not.toContain("values not kept");
  });

  it("says beside a graph that some writes into it are not shown", () => {
    const shown = renderToStaticMarkup(
      createElement(RecordedValueText, { value: { value: { entries: [] } }, note: "some writes into it are not shown here" }),
    );
    expect(shown).toContain("some writes into it are not shown here");
  });

  it("says why a value was not recorded", () => {
    expect(html({ value: null, unrecorded: "a function" })).toContain("not recorded: a function");
  });

  it("shows a whole value as JSON", () => {
    expect(html({ value: "Acme" })).toContain("&quot;Acme&quot;");
  });

  it("says each cut beside the value", () => {
    const cut = html({ value: ["a"], cuts: [{ at: "", items: 312 }, { at: "/0", chars: 9412 }] });
    expect(cut).toContain("first 20 of 312 items");
    expect(cut).toContain("2,000 of 9,412 characters at /0");
  });

  it("never claims more items were kept than there were", () => {
    expect(cutWords({ value: [], cuts: [{ at: "", items: 12 }] })).toEqual(["first 12 of 12 items"]);
  });
});

describe("a long value's preview", () => {
  it("leaves a short value whole", () => {
    expect(previewOf('"Acme"')).toEqual({ preview: '"Acme"', cut: false });
    expect(previewOf("[1,\n 2]")).toMatchObject({ cut: false });
  });

  it("keeps the first two lines of a tall value", () => {
    expect(previewOf("[\n 1,\n 2,\n 3\n]")).toEqual({ preview: "[\n 1,", cut: true });
  });

  it("cuts one very long line", () => {
    const { preview, cut } = previewOf(JSON.stringify("x".repeat(500)));
    expect(cut).toBe(true);
    expect(preview).toHaveLength(160);
  });

  it("renders a toggle only for a cut value, collapsed to begin with", () => {
    expect(html({ value: [1, 2, 3, 4] })).toContain("Show more");
    expect(html({ value: [1, 2, 3, 4] })).not.toContain("3,");
    expect(html({ value: "Acme" })).not.toContain("Show more");
  });
});

describe("the values notice", () => {
  it("is one line per state, and none for kept values", () => {
    expect(valuesNotice({ values: "off", valuesDays: null, recordingReason: "team_setting" })).toBe(
      "Step values are off for this team. A team admin can turn them on in Settings.",
    );
    expect(valuesNotice({ values: "deleted", valuesDays: 7, recordingReason: "team_setting" })).toBe(
      "This run's step values were deleted after 7 days.",
    );
    expect(valuesNotice({ values: "lf", valuesDays: null, recordingReason: null })).toBe(
      "This team's automations run in a cloud lf, which keeps no step values.",
    );
    expect(valuesNotice({ values: "kept", valuesDays: null, recordingReason: "team_setting" })).toBeNull();
  });
});

describe("the value limit's notice", () => {
  it("says how many steps kept no values, and nothing when none", () => {
    expect(leftOutNotice(0)).toBeNull();
    expect(leftOutNotice(1)).toBe("The run's value limit ran out: 1 step kept no values.");
    expect(leftOutNotice(1203)).toBe("The run's value limit ran out: 1,203 steps kept no values.");
  });
});

describe("a write's record", () => {
  const record = { target: "slack:message", action: "create", externalId: "msg-1", committed: true, values: {} };
  it("is named by its type, and by its id only when values are kept", () => {
    expect(recordLabel(record, false)).toBe("Message (slack)");
    expect(recordLabel(record, true)).toBe("Message (slack) msg-1");
  });
});

describe("the writes so far", () => {
  const write = (into: { name: string; path: string[] } | null) => ({
    step: 1,
    file: "sha256:root",
    line: 4,
    outcome: "not_landed" as const,
    into,
    values: null,
    record: null,
  });
  const html = (into: { name: string; path: string[] } | null) =>
    renderToStaticMarkup(createElement(WritesSoFar, { writes: [write(into)], showIds: false, onGoto: () => {} }));

  it("says a write into the run's own graph was written, and one to a system did not land", () => {
    expect(html({ name: "bag", path: ["entries"] })).toContain(">written<");
    expect(html(null)).toContain(">not landed<");
  });
});

describe("a collection built-in that did not record every member", () => {
  const place = { file: "sha256:root", line: 3, col: 3 };
  const trace = [
    { kind: "recording", level: "values", files: [] },
    { kind: "statement", address: "s0", place },
    { kind: "assign", name: "bag", value: { value: { entries: [] } }, address: "s0", place },
    { kind: "statement", address: "s1", place },
    { kind: "block", root: "map", positions: 25, recorded: 1, address: "s1.c0", place },
    { kind: "statement", address: "s1.c0.i0.s0", place },
    {
      kind: "write",
      outcome: "not_landed",
      into: { name: "bag", path: ["entries"] },
      values: { value: { name: "a" } },
      record: { target: "local:entries", action: "create", externalId: null, committed: false, values: { name: "a" } },
      address: "s1.c0.i0.s0",
      place,
    },
    { kind: "statement", address: "s2", place },
  ];
  const steps = buildDebugSteps({ trace, firedFunction: "go" });
  const step = (kind: string) => steps.find((candidate) => candidate.kind === kind);
  const stepHtml = (found: ReturnType<typeof step>) =>
    renderToStaticMarkup(
      createElement(ThisStep, { step: found!, fileName: "go.mvt", event: null, write: null, failureReason: null, showIds: false }),
    );

  it("says the call goes through all its members, and which the trace did not follow", () => {
    expect(stepHtml(step("walk"))).toContain("Goes through 25 items");
    const skipped = stepHtml(step("skipped"));
    expect(skipped).toContain("Iterations 2 to 25 not recorded");
    expect(skipped).toContain("The trace follows the first iterations only.");
  });

  it("says beside the graph its members wrote into which iterations are missing", () => {
    const bag = scopeAt(steps, steps.length - 1).find((item) => item.name === "bag");
    const shown = renderToStaticMarkup(createElement(RecordedValueText, { value: bag!.value, note: bag!.note }));
    expect(shown).toContain("some writes into it are not shown here (iterations 2 to 25 not recorded)");
  });
});
