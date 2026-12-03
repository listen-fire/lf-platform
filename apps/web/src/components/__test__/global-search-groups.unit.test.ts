import { CODE_GROUP_TITLE, catalogHits, codeHref, groupResults, type CatalogHit, type CatalogHits, type CodeHit, type NodeHit } from "../global-search-groups";

const node = (nodeId: string, nodeTypeId: string, nodeTypeName: string): NodeHit => ({
  nodeId,
  nodeTypeId,
  nodeTypeName,
  iconSvg: null,
  displayValue: nodeId,
});
const emptyHits: CatalogHits = { credentials: [], adapters: [], plugins: [] };
const hit = (key: string): CatalogHit => ({ key, name: key, detail: null, href: `/${key}` });
const withEmailBuiltIn = {
  credentials: [],
  builtIns: [{ channel: "email", system: "Email", identity: null }],
} as unknown as Parameters<typeof catalogHits>[0]["credentials"];
const adapters = {
  items: [{ slug: "stripe-live", name: "Stripe", description: "" }],
} as unknown as Parameters<typeof catalogHits>[0]["adapters"];
const plugins = {
  packages: [
    { package: "@acme/words", slug: "words", pluginNames: ["a", "b"], state: "ready", kind: null, reason: null },
  ],
} as unknown as Parameters<typeof catalogHits>[0]["plugins"];
const code = (id: string, line: number): CodeHit => ({ id, name: `Automation ${id}`, line, text: "import stripe" });

describe("Cmd-K result groups", () => {
  it("lists one group per kind of record, then the code group last", () => {
    const groups = groupResults({ nodes: [node("a", "t1", "Company"), node("b", "t2", "Person"), node("c", "t1", "Company")], code: [code("m1", 4)], catalog: emptyHits });
    expect(groups.map((group) => group.title)).toEqual(["Company", "Person", CODE_GROUP_TITLE]);
    expect(groups[0].entries.map((entry) => entry.key)).toEqual(["a", "c"]);
  });

  it("has no code group when nothing in the code matched", () => {
    expect(groupResults({ nodes: [node("a", "t1", "Company")], code: [], catalog: emptyHits }).map((group) => group.title)).toEqual(["Company"]);
  });

  it("shows only code when there are no records, as on a deployment without the knowledge graph", () => {
    expect(groupResults({ nodes: [], code: [code("m1", 4)], catalog: emptyHits }).map((group) => group.title)).toEqual([CODE_GROUP_TITLE]);
  });

  it("links a code line to its automation opened at that line", () => {
    const [group] = groupResults({ nodes: [], code: [code("m 1", 12)], catalog: emptyHits });
    expect(group.entries[0]).toMatchObject({ href: "/movements/m%201?line=12" });
    expect(codeHref(code("m1", 3))).toBe("/movements/m1?line=3");
  });

  it("keeps two matches on different lines of one automation as separate entries", () => {
    const [group] = groupResults({ nodes: [], code: [code("m1", 1), code("m1", 9)], catalog: emptyHits });
    expect(new Set(group.entries.map((entry) => entry.key)).size).toBe(2);
  });

  it("orders the groups: records, Credentials, Adapters, Plugins, Code", () => {
    const catalog = { credentials: [hit("c")], adapters: [hit("a")], plugins: [hit("p")] };
    const titles = groupResults({ nodes: [node("a", "t1", "Company")], code: [code("m1", 4)], catalog }).map((g) => g.title);
    expect(titles).toEqual(["Company", "Credentials", "Adapters", "Plugins", CODE_GROUP_TITLE]);
  });

  it("leaves an empty group out", () => {
    expect(groupResults({ nodes: [], code: [], catalog: emptyHits })).toEqual([]);
  });

  it("a built-in channel opens its built-in address", () => {
    expect(catalogHits({ query: "mail", credentials: withEmailBuiltIn }).credentials[0].href).toBe("/credentials/builtin/email");
  });

  it("an adapter opens its detail by slug", () => {
    expect(catalogHits({ query: "STRIPE", adapters }).adapters[0]).toMatchObject({ href: "/adapters/stripe-live", detail: "stripe-live" });
  });

  it("a team plugin package opens its detail, naming its module", () => {
    expect(catalogHits({ query: "words", plugins }).plugins[0]).toMatchObject({
      href: "/plugins/%40acme/words?module=words",
      detail: "2 plugins",
    });
  });

  it("shows at most five per group and nothing for a blank query", () => {
    const many = { items: Array.from({ length: 8 }, (_, i) => ({ slug: `s${i}`, name: `Mail ${i}`, description: "" })) } as unknown as Parameters<typeof catalogHits>[0]["adapters"];
    expect(catalogHits({ query: "mail", adapters: many }).adapters).toHaveLength(5);
    expect(catalogHits({ query: " ", adapters: many }).adapters).toEqual([]);
  });
});
