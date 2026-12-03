import {
  addChoices,
  addedHref,
  authStrategyFromForm,
  canInstall,
  firstStep,
  shouldProbeMcpSave,
  stepAfterMcpProbe,
  type ModulePreview,
} from "../add-your-own-steps";

const offer = {
  slug: "acme",
  description: null,
  protocol: "2.1",
  connections: { triggers: [], methods: ["readRecord"] },
  plugins: null,
};
const slugTaken = {
  kind: "slug-installed" as const,
  message: "Already installed.",
};
const failure = { kind: "unreachable" as const, message: "No answer." };

describe("firstStep", () => {
  it("the Plugins page goes straight to the address form", () =>
    expect(firstStep({ from: "plugins", mcpAvailable: true })).toEqual({
      step: "address",
    }));
  it("the Adapters page asks which kind first", () =>
    expect(firstStep({ from: "adapters", mcpAvailable: true })).toEqual({
      step: "choose",
    }));
  it("with MCP off the Adapters page skips the choice", () =>
    expect(firstStep({ from: "adapters", mcpAvailable: false })).toEqual({
      step: "address",
    }));
});

describe("canInstall", () => {
  it("a clean read can be installed", () =>
    expect(canInstall({ ok: true, offer, problems: [] })).toBe(true));
  it("a preview with a problem cannot be installed", () =>
    expect(canInstall({ ok: true, offer, problems: [slugTaken] })).toBe(false));
  it("a failed read cannot be installed", () =>
    expect(canInstall({ ok: false, failure } satisfies ModulePreview)).toBe(
      false,
    ));
});

describe("addedHref", () => {
  it("a module with connections lands on its adapter", () =>
    expect(addedHref({ slug: "acme", offer })).toBe("/adapters/acme"));
  it("a plugin only module lands on its package, with its slug", () =>
    expect(
      addedHref({
        slug: "words",
        offer: {
          ...offer,
          slug: "words",
          connections: null,
          plugins: { package: "@acme/words", importLine: "", plugins: [] },
        },
      }),
    ).toBe("/plugins/%40acme/words?module=words"));
});

describe("authStrategyFromForm", () => {
  it("bearer ignores any header text", () =>
    expect(
      authStrategyFromForm({ kind: "bearer", header: "X-Ignored" }),
    ).toEqual({ ok: true, strategy: { kind: "bearer" } }));
  it("shared secret with no header name keeps the kind and leaves the header to the protocol default", () => {
    expect(authStrategyFromForm({ kind: "shared_secret", header: "" })).toEqual(
      { ok: true, strategy: { kind: "shared_secret" } },
    );
    expect(
      authStrategyFromForm({ kind: "shared_secret", header: "   " }),
    ).toEqual({ ok: true, strategy: { kind: "shared_secret" } });
  });
  it("shared secret with a named header carries it, trimmed", () =>
    expect(
      authStrategyFromForm({ kind: "shared_secret", header: " X-Acme-Key " }),
    ).toEqual({
      ok: true,
      strategy: { kind: "shared_secret", header: "X-Acme-Key" },
    }));
  it("refuses a header name that is not a valid header token", () => {
    for (const header of ["X Acme", "X-Acme:", "Ключ", "a,b"])
      expect(authStrategyFromForm({ kind: "shared_secret", header }).ok).toBe(
        false,
      );
  });
});

describe("addChoices", () => {
  it("offers MCP to everyone and a module server to admins only", () => {
    expect(addChoices({ mcpAvailable: true, mayManage: true })).toEqual([
      "mcp",
      "server",
    ]);
    expect(addChoices({ mcpAvailable: true, mayManage: false })).toEqual([
      "mcp",
    ]);
    expect(addChoices({ mcpAvailable: false, mayManage: true })).toEqual([
      "server",
    ]);
    expect(addChoices({ mcpAvailable: false, mayManage: false })).toEqual([]);
  });
});

describe("stepAfterMcpProbe", () => {
  it("an address that opens the server by itself is held for a warning", () =>
    expect(stepAfterMcpProbe({ ok: true, opensWithoutSignIn: true })).toEqual({
      next: "warn",
    }));
  it("an address that needs a sign in is saved as normal", () =>
    expect(stepAfterMcpProbe({ ok: true, opensWithoutSignIn: false })).toEqual({
      next: "save",
    }));
  it("a refused address shows the refusal and saves nothing", () =>
    expect(
      stepAfterMcpProbe({ ok: false, message: "That address is not public." }),
    ).toEqual({ next: "refuse", message: "That address is not public." }));
});

describe("shouldProbeMcpSave", () => {
  it("probes a new credential's address", () => {
    expect(
      shouldProbeMcpSave({ isNew: true, typedAddress: "https://a", storedAddress: undefined }),
    ).toBe(true);
  });

  it("probes an edit that changed the address", () => {
    expect(
      shouldProbeMcpSave({ isNew: false, typedAddress: "https://b", storedAddress: "https://a" }),
    ).toBe(true);
  });

  it("does not probe an edit that left the address as stored", () => {
    expect(
      shouldProbeMcpSave({ isNew: false, typedAddress: "https://a", storedAddress: "https://a" }),
    ).toBe(false);
    expect(
      shouldProbeMcpSave({ isNew: false, typedAddress: undefined, storedAddress: "https://a" }),
    ).toBe(false);
  });
});
