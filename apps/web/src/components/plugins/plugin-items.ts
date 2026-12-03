import type { RouterOutputs } from '@/lib/trpc';

export type PluginListItem = RouterOutputs['views']['plugins']['list']['packages'][number];
export type PluginDetail = NonNullable<RouterOutputs['views']['plugins']['get']>;

/** Which item an address names. A team item is told apart by its module, since a skipped module is listed under the package that blocked it. */
export interface PluginAddress {
  package: string;
  slug: string | null;
}

export function pluginMatches(item: PluginListItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === '') return true;
  return [item.package, item.description ?? '', ...item.pluginNames].some((text) => text.toLowerCase().includes(needle));
}

/** Bundled and team packages in one order; two items of one package keep their module order. */
export function sortedPlugins(items: PluginListItem[]): PluginListItem[] {
  return [...items].sort((a, b) => a.package.localeCompare(b.package) || (a.slug ?? '').localeCompare(b.slug ?? ''));
}

/** `@acme/words` becomes `/plugins/%40acme/words`; a team item adds its module, which tells it from a twin. */
export function pluginHref(packageTag: string, slug: string | null = null): string {
  const path = `/plugins/${packageTag.split('/').map(encodeURIComponent).join('/')}`;
  return slug === null ? path : `${path}?module=${encodeURIComponent(slug)}`;
}

function decoded(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    // No package has this spelling, so the pane answers "Not found".
    return raw;
  }
}

export function packageOfSegments(segments: string[]): string {
  return segments.map(decoded).join('/');
}

export function sameItem(item: PluginListItem, address: PluginAddress): boolean {
  return item.package === address.package && (address.slug === null || item.slug === address.slug);
}

export function addressOf(item: PluginListItem): PluginAddress {
  return { package: item.package, slug: item.slug };
}
