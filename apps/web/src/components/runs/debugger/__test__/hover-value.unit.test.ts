import { tokenizeDocument } from "@/components/movements/movement-language";

import { hoverValueOf } from "../hover-value";

const scope = [
  { name: "m", value: { value: { Subject: "Hi" } } },
  { name: "Subject", value: { value: "shadow" } },
  { name: "n", value: null },
  { name: "big", value: { leftOut: "value_limit" as const } },
  { name: "bag", value: { value: { entries: [] } }, note: "some writes into it are not shown here" },
];

function hoverAt(line: string, word: string, nth = 0) {
  const tokens = tokenizeDocument(line)[0];
  const indexes = tokens.flatMap((token, i) => (token.text === word ? [i] : []));
  return hoverValueOf(scope, tokens, indexes[nth]);
}

describe("hovering a name in the code", () => {
  it("shows the value of a name in scope", () => {
    expect(hoverAt("x = m", "m")).toEqual({ name: "m", value: { value: { Subject: "Hi" } } });
  });

  it("shows a name whose value was not kept, as such", () => {
    expect(hoverAt("x = n", "n")).toEqual({ name: "n", value: null });
  });

  it("shows a name whose value the run's value limit left out, as such", () => {
    expect(hoverAt("x = big", "big")).toEqual({ name: "big", value: { leftOut: "value_limit" } });
  });

  it("shows what a graph's value cannot show", () => {
    expect(hoverAt("x = bag", "bag")).toEqual({ name: "bag", value: { value: { entries: [] } }, note: "some writes into it are not shown here" });
  });

  it("shows nothing for a name not in scope", () => {
    expect(hoverAt("x = other", "other")).toBeNull();
  });

  it("shows nothing for a field read off a name, even when a variable has its name", () => {
    expect(hoverAt("x = m.Subject", "Subject")).toBeNull();
  });

  it("shows nothing for an edge name in a walk's head, but the alias it binds", () => {
    expect(hoverAt("inbox-[m:Subject]-> { }", "Subject")).toBeNull();
    expect(hoverAt("inbox-[m:Subject]-> { }", "m")?.name).toBe("m");
  });

  it("shows nothing for keywords or text", () => {
    expect(hoverAt('write m { text: "m" }', "write")).toBeNull();
  });
});
