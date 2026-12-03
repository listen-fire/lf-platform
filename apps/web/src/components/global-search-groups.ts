import type { RouterOutputs } from "@/lib/trpc";

import { pluginHref } from "./plugins/plugin-items";

// What Cmd-K shows, as groups in the order the person sees them and moves
// through them with the arrow keys: one group per kind of record, then the
// lines of code that matched.

export interface NodeHit {
  nodeId: string;
  nodeTypeId: string;
  nodeTypeName: string;
  iconSvg: string | null;
  displayValue: string | null;
}

export interface CodeHit {
  id: string;
  name: string;
  line: number;
  text: string;
}

/** A credential, adapter or plugin whose name matched, with the address of its detail. */
export interface CatalogHit {
  key: string;
  name: string;
  detail: string | null;
  href: string;
}

export interface CatalogHits {
  credentials: CatalogHit[];
  adapters: CatalogHit[];
  plugins: CatalogHit[];
}

export type SearchEntry =
  | { kind: "node"; key: string; href: string; hit: NodeHit }
  | { kind: "catalog"; key: string; href: string; hit: CatalogHit }
  | { kind: "code"; key: string; href: string; hit: CodeHit };

export interface SearchGroup {
  key: string;
  title: string;
  entries: SearchEntry[];
}

export const CODE_GROUP_TITLE = "Code";

/** Opens the automation's code with the matching line in view. */
export function codeHref(hit: CodeHit): string {
  return `/movements/${encodeURIComponent(hit.id)}?line=${hit.line}`;
}

type CredentialsList = RouterOutputs["views"]["credentials"]["list"];
type AdaptersList = RouterOutputs["views"]["adapters"]["list"];
type PluginsList = RouterOutputs["views"]["plugins"]["list"];

const CATALOG_GROUP_LIMIT = 5;

function firstMatches<T>(items: readonly T[], query: string, nameOf: (item: T) => string): T[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return [];
  return items.filter((item) => nameOf(item).toLowerCase().includes(needle)).slice(0, CATALOG_GROUP_LIMIT);
}

function pluginCount(count: number): string {
  return count === 1 ? "1 plugin" : `${count} plugins`;
}

/** The lists already leave out built-ins nobody can use, so nothing hidden is matched here. */
export function catalogHits(input: {
  query: string;
  credentials?: CredentialsList;
  adapters?: AdaptersList;
  plugins?: PluginsList;
}): CatalogHits {
  const { query } = input;
  const credentials: CatalogHit[] = [
    ...firstMatches(input.credentials?.credentials ?? [], query, (facts) => facts.name).map((facts) => ({
      key: `credential:${facts.id}`,
      name: facts.name,
      detail: facts.system,
      href: `/credentials/${facts.id}`,
    })),
    ...firstMatches(input.credentials?.builtIns ?? [], query, (facts) => facts.channel).map((facts) => ({
      key: `built-in:${facts.channel}`,
      name: facts.channel,
      detail: facts.system,
      href: `/credentials/builtin/${facts.channel}`,
    })),
  ].slice(0, CATALOG_GROUP_LIMIT);
  return {
    credentials,
    adapters: firstMatches(input.adapters?.items ?? [], query, (item) => item.name).map((item) => ({
      key: `adapter:${item.slug}`,
      name: item.name,
      detail: item.slug,
      href: `/adapters/${encodeURIComponent(item.slug)}`,
    })),
    plugins: firstMatches(input.plugins?.packages ?? [], query, (item) => item.package).map((item) => ({
      key: `plugin:${item.package}:${item.slug ?? ""}`,
      name: item.package,
      detail: pluginCount(item.pluginNames.length),
      href: pluginHref(item.package, item.slug),
    })),
  };
}

function catalogGroup(key: string, title: string, hits: readonly CatalogHit[]): SearchGroup[] {
  if (hits.length === 0) return [];
  return [{ key, title, entries: hits.map((hit) => ({ kind: "catalog", key: hit.key, href: hit.href, hit })) }];
}

export function groupResults(input: { nodes: readonly NodeHit[]; code: readonly CodeHit[]; catalog: CatalogHits }): SearchGroup[] {
  const { nodes, code, catalog } = input;
  const groups: SearchGroup[] = [];
  for (const hit of nodes) {
    const key = `node-type:${hit.nodeTypeId}`;
    let group = groups.find((candidate) => candidate.key === key);
    if (group === undefined) {
      group = { key, title: hit.nodeTypeName, entries: [] };
      groups.push(group);
    }
    group.entries.push({ kind: "node", key: hit.nodeId, href: `/nodes/${hit.nodeId}`, hit });
  }
  groups.push(
    ...catalogGroup("credentials", "Credentials", catalog.credentials),
    ...catalogGroup("adapters", "Adapters", catalog.adapters),
    ...catalogGroup("plugins", "Plugins", catalog.plugins),
  );
  if (code.length > 0) {
    groups.push({
      key: "code",
      title: CODE_GROUP_TITLE,
      entries: code.map((hit) => ({ kind: "code", key: `${hit.id}:${hit.line}`, href: codeHref(hit), hit })),
    });
  }
  return groups;
}
