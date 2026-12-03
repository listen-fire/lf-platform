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

/** The list's two groups, as the adapters' list has: what ships with Listen-Fire, and what the team installed. */
export function groupedPlugins(items: PluginListItem[]): { builtIn: PluginListItem[]; team: PluginListItem[] } {
  const sorted = sortedPlugins(items);
  return { builtIn: sorted.filter((item) => item.origin === 'bundled'), team: sorted.filter((item) => item.origin === 'team') };
}

function addedDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Where a package comes from, quietly, under its name. */
export function pluginAddedLine(detail: Pick<PluginDetail, 'origin' | 'team'>): string {
  if (detail.origin === 'bundled' || detail.team === null) return 'Built in';
  return detail.team.addedOn === null ? 'Listen-Fire server' : `Listen-Fire server \u00b7 added on ${addedDate(detail.team.addedOn)}`;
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

/** The one item an address chose. A bare package address (no module) chooses the working module over a skipped twin. */
export function chosenItem(items: PluginListItem[], address: PluginAddress): PluginListItem | null {
  const named = items.filter((item) => item.package === address.package && (address.slug === null || item.slug === address.slug));
  return named.find((item) => item.state === 'ready') ?? named[0] ?? null;
}

export type PluginSkipKind = NonNullable<PluginListItem['kind']>;

interface SkipNote {
  /** The short label on a row and in the pane header. */
  label: string;
  /** What is wrong, and what to do about it; `reason` is the server's own detail. */
  explain: (reason: string) => string;
}

const withoutTrailingStop = (text: string) => text.replace(/[.\s]+$/, '');

function skipNote(kind: PluginSkipKind): SkipNote {
  switch (kind) {
    case 'name-taken':
      return {
        label: 'Not in use',
        explain: (reason) =>
          `A plugin name from this module is already used by another plugin on your team (${withoutTrailingStop(reason)}). Rename it on the server, then refresh it.`,
      };
    case 'package-held':
      return {
        label: 'Not in use',
        explain: (reason) => `Another installed module already serves this package (${withoutTrailingStop(reason)}). Its plugins are not available from this module.`,
      };
    case 'package-reserved':
      return {
        label: 'Not in use',
        explain: (reason) =>
          `Packages starting with @lf/ or @lf-platform/ belong to Listen-Fire (${withoutTrailingStop(reason)}). Rename the package on the server, then refresh it.`,
      };
    case 'specs-refused':
      return {
        label: "Can't be read",
        explain: (reason) => `This release can't read this module's plugin specs (${withoutTrailingStop(reason)}). Refresh it from its server.`,
      };
    default: {
      const unreachable: never = kind;
      return unreachable;
    }
  }
}

/** What to tell a person about a package its module left unused; null for a ready one. */
export function skipNoteOf(item: Pick<PluginListItem, 'kind' | 'reason'>): { label: string; text: string } | null {
  if (item.kind === null) return null;
  const note = skipNote(item.kind);
  return { label: note.label, text: note.explain(item.reason ?? 'no reason given') };
}

export function addressOf(item: PluginListItem): PluginAddress {
  return { package: item.package, slug: item.slug };
}
