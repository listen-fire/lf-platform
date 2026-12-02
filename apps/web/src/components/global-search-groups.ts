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

export type SearchEntry =
  | { kind: "node"; key: string; href: string; hit: NodeHit }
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

export function groupResults(nodes: readonly NodeHit[], code: readonly CodeHit[]): SearchGroup[] {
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
  if (code.length > 0) {
    groups.push({
      key: "code",
      title: CODE_GROUP_TITLE,
      entries: code.map((hit) => ({ kind: "code", key: `${hit.id}:${hit.line}`, href: codeHref(hit), hit })),
    });
  }
  return groups;
}
