import type { RouterOutputs } from "@/lib/trpc";
import { pluginHref } from "@/components/plugins/plugin-items";

export type ModulePreview = RouterOutputs["views"]["remoteAdapter"]["preview"];
export type ModuleDependents =
  RouterOutputs["views"]["remoteAdapter"]["previewRemoval"];

/** Choosing MCP leaves this dialog for the credential form, so it has no step of its own. */
export type AddStep =
  | { step: "choose" }
  | { step: "address" }
  | { step: "reading" }
  | { step: "offer"; preview: ModulePreview }
  | { step: "installing" };

/** The Plugins page can only add a module server; the Adapters page asks which kind while MCP is on. */
export function firstStep(input: {
  from: "adapters" | "plugins";
  mcpAvailable: boolean;
}): AddStep {
  return input.from === "adapters" && input.mcpAvailable
    ? { step: "choose" }
    : { step: "address" };
}

/** What each kind of person may add: any member an MCP server, only a team admin a module server. */
export function addChoices(input: {
  mcpAvailable: boolean;
  mayManage: boolean;
}): ("mcp" | "server")[] {
  return [
    ...(input.mcpAvailable ? (["mcp"] as const) : []),
    ...(input.mayManage ? (["server"] as const) : []),
  ];
}

/** What the probe of an MCP address leads to, before a credential is created. */
export type McpAddressStep =
  | { next: "save" }
  | { next: "warn" }
  | { next: "refuse"; message: string };

export type McpProbeAnswer =
  | { ok: true; opensWithoutSignIn: boolean }
  | { ok: false; message: string };

/** An address that opens the server with no sign in may itself be a key, so it is confirmed before everyone on the team can see it. */
export function stepAfterMcpProbe(answer: McpProbeAnswer): McpAddressStep {
  if (!answer.ok) return { next: "refuse", message: answer.message };
  return answer.opensWithoutSignIn ? { next: "warn" } : { next: "save" };
}

/** A new credential's address is always asked about; an edit asks again only when the address was changed. */
export function shouldProbeMcpSave(input: {
  isNew: boolean;
  typedAddress: string | undefined;
  storedAddress: string | undefined;
}): boolean {
  if (input.isNew) return true;
  if (input.typedAddress === undefined) return false;
  return input.typedAddress.trim() !== (input.storedAddress ?? "").trim();
}

/** The server was read and nothing stops it being installed. */
export function canInstall(preview: ModulePreview): boolean {
  return preview.ok && preview.problems.length === 0;
}

/** Where the person lands after adding: the adapter when it offers connections, else its plugin package. */
export function addedHref(input: {
  slug: string;
  offer: Extract<ModulePreview, { ok: true }>["offer"];
}): string {
  const { offer } = input;
  if (offer.connections !== null || offer.plugins === null)
    return `/adapters/${encodeURIComponent(input.slug)}`;
  return pluginHref(offer.plugins.package, input.slug);
}

export type AuthKind = "bearer" | "shared_secret";

/** What the protocol sends when a shared secret install names no header (adapter-protocol.md, "auth"). */
export const DEFAULT_SHARED_SECRET_HEADER = "x-listen-fire-adapter-secret";

const HEADER_TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

export type AuthStrategyResult =
  | {
      ok: true;
      strategy: { kind: "bearer" } | { kind: "shared_secret"; header?: string };
    }
  | { ok: false; message: string };

/** An empty header name is the shared secret kind with the protocol's default header, never bearer. */
export function authStrategyFromForm(input: {
  kind: AuthKind;
  header: string;
}): AuthStrategyResult {
  if (input.kind === "bearer")
    return { ok: true, strategy: { kind: "bearer" } };
  const header = input.header.trim();
  if (header === "") return { ok: true, strategy: { kind: "shared_secret" } };
  if (!HEADER_TOKEN.test(header))
    return {
      ok: false,
      message:
        "A header name uses letters, digits and these marks only: ! # $ % & ' * + - . ^ _ ` | ~",
    };
  return { ok: true, strategy: { kind: "shared_secret", header } };
}
