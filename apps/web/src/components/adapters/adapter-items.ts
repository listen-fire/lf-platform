import type { RouterOutputs } from '@/lib/trpc';

export type AdapterListItem = RouterOutputs['views']['adapters']['list']['items'][number];
export type AdapterDetail = NonNullable<RouterOutputs['views']['adapters']['get']>;
export type AdapterKind = AdapterListItem['kind'];

export function adapterMatches(item: AdapterListItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === '') return true;
  return [item.name, item.slug, item.description].some((text) => text.toLowerCase().includes(needle));
}

/** Bundled and team items in one order, by name with case folded. */
export function sortedAdapters(items: AdapterListItem[]): AdapterListItem[] {
  return [...items].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.slug.localeCompare(b.slug));
}

/** A malformed address stays as written: no adapter has that slug, so the pane answers "Not found". */
export function slugFromAddress(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** The list's two groups: what ships with Listen-Fire, and what the team installed (servers and MCP servers). */
export function groupedAdapters(items: AdapterListItem[]): { builtIn: AdapterListItem[]; team: AdapterListItem[] } {
  const sorted = sortedAdapters(items);
  return { builtIn: sorted.filter((i) => i.kind === 'built-in'), team: sorted.filter((i) => i.kind !== 'built-in') };
}

export function kindTag(kind: AdapterKind): string | null {
  switch (kind) {
    case 'built-in':
      return null;
    case 'server':
      return 'Server';
    case 'mcp':
      return 'MCP';
    default: {
      const unreachable: never = kind;
      return unreachable;
    }
  }
}

function addedDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function addedLine(detail: Pick<AdapterDetail, 'kind' | 'added'>): string {
  const { kind, added } = detail;
  if (kind === 'built-in' || added === null) return 'Built in';
  const what = kind === 'mcp' ? 'MCP server' : 'Listen-Fire server';
  return `${what} · added ${added.by === null ? '' : `by ${added.by} `}on ${addedDate(added.on)}`;
}

export function mcpRemainingNote(count: number): string {
  return count === 1 ? '1 credential still uses it' : `${count} credentials still use it`;
}

/** What "Add credential" starts with: an MCP server's stored address, so the person types only their token. */
export function credentialPrefill(detail: Pick<AdapterDetail, 'kind' | 'mcp'>): Record<string, string> | undefined {
  return detail.kind === 'mcp' && detail.mcp !== null ? { url: detail.mcp.address } : undefined;
}
