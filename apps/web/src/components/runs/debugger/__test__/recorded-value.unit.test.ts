import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { RecordedValueText, cutWords, previewOf } from "../recorded-value";
import { valuesNotice } from "../run-debugger";
import { recordLabel } from "../panels";

const html = (value: Parameters<typeof RecordedValueText>[0]["value"]) => renderToStaticMarkup(createElement(RecordedValueText, { value }));

describe("RecordedValueText", () => {
  it("says a missing value was not kept", () => {
    expect(html(null)).toContain("values not kept");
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
    expect(previewOf("[\n 1\n]")).toMatchObject({ cut: false });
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

describe("a write's record", () => {
  const record = { target: "slack:message", action: "create", externalId: "msg-1", committed: true, values: {} };
  it("is named by its type, and by its id only when values are kept", () => {
    expect(recordLabel(record, false)).toBe("Message (slack)");
    expect(recordLabel(record, true)).toBe("Message (slack) msg-1");
  });
});
