import { EditorState } from "@codemirror/state";
import { SearchQuery, searchKeymap } from "@codemirror/search";

import { COUNT_CAP, countLabel, countMatches, editorSearch } from "../editor-search";

// Far more lines than any viewport draws, so a match near the end is one the
// browser's own find could not see.
const longDocument = Array.from({ length: 5000 }, (_, i) => `line ${i}${i % 1000 === 999 ? " needle" : ""}`).join("\n");

const stateOf = (doc: string, anchor = 0) => EditorState.create({ doc, selection: { anchor }, extensions: [editorSearch] });

describe("the editor's search", () => {
  it("binds Cmd-F to open the search panel", () => {
    expect(searchKeymap.some((binding) => binding.key === "Mod-f")).toBe(true);
  });

  it("counts matches across the whole document", () => {
    const query = new SearchQuery({ search: "needle" });
    expect(countMatches(stateOf(longDocument), query)).toEqual({ total: 5, current: null, capped: false, exhausted: false });
  });

  it("says which match the selection is on", () => {
    const at = longDocument.indexOf("needle");
    const state = EditorState.create({ doc: longDocument, selection: { anchor: at, head: at + 6 } });
    expect(countLabel(new SearchQuery({ search: "needle" }), countMatches(state, new SearchQuery({ search: "needle" })))).toBe("1 of 5");
  });

  it("honours case sensitivity and regular expressions", () => {
    expect(countMatches(stateOf("Ab ab AB"), new SearchQuery({ search: "ab" })).total).toBe(3);
    expect(countMatches(stateOf("Ab ab AB"), new SearchQuery({ search: "ab", caseSensitive: true })).total).toBe(1);
    expect(countMatches(stateOf("a1 b22"), new SearchQuery({ search: "\\d+", regexp: true })).total).toBe(2);
  });

  it("labels an empty query with nothing and a miss with No results", () => {
    const state = stateOf("abc");
    expect(countLabel(new SearchQuery({ search: "" }), countMatches(state, new SearchQuery({ search: "" })))).toBe("");
    expect(countLabel(new SearchQuery({ search: "z" }), countMatches(state, new SearchQuery({ search: "z" })))).toBe("No results");
  });

  it("stops counting at the cap and says so", () => {
    const count = countMatches(stateOf("a".repeat(COUNT_CAP + 50)), new SearchQuery({ search: "a" }));
    expect(count).toMatchObject({ total: COUNT_CAP, capped: true });
    expect(countLabel(new SearchQuery({ search: "a" }), count)).toBe("10,000+ found");
  });

  it("gives a regular expression a time budget and reports an unknown count when it runs out", () => {
    let clock = 0;
    const now = () => (clock += 10);
    const query = new SearchQuery({ search: "a", regexp: true });
    const count = countMatches(stateOf("a ".repeat(1000)), query, { budgetMs: 25, now });
    expect(count.exhausted).toBe(true);
    expect(count.total).toBeLessThan(10);
    expect(countLabel(query, count)).toBe("many found");
  });

  it("counts a plain-text query exactly however long it takes", () => {
    const now = () => Number.MAX_SAFE_INTEGER;
    const count = countMatches(stateOf("a ".repeat(1000)), new SearchQuery({ search: "a" }), { budgetMs: 0, now });
    expect(count).toMatchObject({ total: 1000, exhausted: false });
  });
});
