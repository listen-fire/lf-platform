import { CODE_GROUP_TITLE, codeHref, groupResults, type CodeHit, type NodeHit } from "../global-search-groups";

const node = (nodeId: string, nodeTypeId: string, nodeTypeName: string): NodeHit => ({
  nodeId,
  nodeTypeId,
  nodeTypeName,
  iconSvg: null,
  displayValue: nodeId,
});
const code = (id: string, line: number): CodeHit => ({ id, name: `Automation ${id}`, line, text: "import stripe" });

describe("Cmd-K result groups", () => {
  it("lists one group per kind of record, then the code group last", () => {
    const groups = groupResults([node("a", "t1", "Company"), node("b", "t2", "Person"), node("c", "t1", "Company")], [code("m1", 4)]);
    expect(groups.map((group) => group.title)).toEqual(["Company", "Person", CODE_GROUP_TITLE]);
    expect(groups[0].entries.map((entry) => entry.key)).toEqual(["a", "c"]);
  });

  it("has no code group when nothing in the code matched", () => {
    expect(groupResults([node("a", "t1", "Company")], []).map((group) => group.title)).toEqual(["Company"]);
  });

  it("shows only code when there are no records, as on a deployment without the knowledge graph", () => {
    expect(groupResults([], [code("m1", 4)]).map((group) => group.title)).toEqual([CODE_GROUP_TITLE]);
  });

  it("links a code line to its automation opened at that line", () => {
    const [group] = groupResults([], [code("m 1", 12)]);
    expect(group.entries[0]).toMatchObject({ href: "/movements/m%201?line=12" });
    expect(codeHref(code("m1", 3))).toBe("/movements/m1?line=3");
  });

  it("keeps two matches on different lines of one automation as separate entries", () => {
    const [group] = groupResults([], [code("m1", 1), code("m1", 9)]);
    expect(new Set(group.entries.map((entry) => entry.key)).size).toBe(2);
  });
});
