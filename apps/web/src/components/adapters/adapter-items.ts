import type { RouterOutputs } from '@/lib/trpc';

export type AdapterListItem = RouterOutputs['views']['adapters']['list']['items'][number];
export type AdapterDetail = NonNullable<RouterOutputs['views']['adapters']['get']>;

export function adapterMatches(item: AdapterListItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === '') return true;
  return [item.name, item.slug, item.description].some((text) => text.toLowerCase().includes(needle));
}

/** Bundled and team items in one order, by name with case folded. */
export function sortedAdapters(items: AdapterListItem[]): AdapterListItem[] {
  return [...items].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.slug.localeCompare(b.slug));
}
