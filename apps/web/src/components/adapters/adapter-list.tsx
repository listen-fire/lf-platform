'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';

import { ListSearch } from '@/components/list-detail/list-search';
import { ServiceIcon } from '@/components/service-icon';
import { Badge } from '@/components/ui';

import { adapterMatches, groupedAdapters, kindTag, type AdapterListItem } from './adapter-items';

/** Intrinsic adapters have no brand of their own, so they share the native mark. */
const ICON_ALIASES: Record<string, string> = {
  'native-valuations': 'NATIVE',
  kg: 'NATIVE',
};

/** ServiceIcon keys are uppercase service types; a bundled slug that is not one falls back to a generic mark inside ServiceIcon. */
export function adapterIconType(item: Pick<AdapterListItem, 'slug' | 'kind'>): string {
  if (item.kind === 'mcp') return 'MCP';
  return ICON_ALIASES[item.slug] ?? item.slug.toUpperCase();
}

export function capabilitiesLine(item: Pick<AdapterListItem, 'reads' | 'writes' | 'listensForEvents'>): string {
  const can = [item.reads && 'reads', item.writes && 'writes', item.listensForEvents && 'listens'].filter(
    (word): word is string => word !== false,
  );
  return can.length === 0 ? 'Nothing yet' : can.join(' · ');
}

function AdapterRow({ item, selected }: { item: AdapterListItem; selected: boolean }) {
  return (
    <Link
      href={`/adapters/${encodeURIComponent(item.slug)}`}
      aria-current={selected ? 'true' : undefined}
      className={`mx-1.5 my-px flex gap-3 rounded-lg px-3 py-[9px] transition-colors ${
        selected ? 'bg-primary-50' : 'hover:bg-gray-50'
      }`}
    >
      <div className="flex h-[42px] w-[42px] shrink-0 items-center justify-center self-center rounded-[10px] bg-gray-100 text-gray-600">
        <ServiceIcon type={adapterIconType(item)} className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1 text-[12px]">
        <div className="flex items-center gap-1.5">
          <span className="min-w-0 truncate text-[13px] font-medium text-gray-900">{item.name}</span>
          {kindTag(item.kind) !== null && <Badge tone="blue">{kindTag(item.kind)}</Badge>}
        </div>
        <div className="mt-0.5 truncate text-gray-500">
          {item.state === 'invalid' ? <span className="text-amber-700">Can&apos;t be read</span> : capabilitiesLine(item)}
        </div>
      </div>
    </Link>
  );
}

function Group({ title, items, selectedSlug }: { title: string; items: AdapterListItem[]; selectedSlug: string | null }) {
  if (items.length === 0) return null;
  return (
    <section>
      <h2 className="px-4 pb-1 pt-2.5 text-[11px] font-medium uppercase tracking-wide text-gray-400">{title}</h2>
      {items.map((item) => (
        <AdapterRow key={item.slug} item={item} selected={item.slug === selectedSlug} />
      ))}
    </section>
  );
}

export function AdapterList({ items, selectedSlug }: { items: AdapterListItem[]; selectedSlug: string | null }) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => groupedAdapters(items.filter((item) => adapterMatches(item, query))), [items, query]);
  const shownCount = groups.builtIn.length + groups.team.length;
  const narrowed = query.trim() !== '';

  return (
    <div className="flex min-h-0 flex-col">
      <div className="border-b border-gray-50 px-3 pb-1.5 pt-2.5">
        <div className="flex gap-1.5">
          <ListSearch value={query} onChange={setQuery} placeholder="Search name, slug, description" label="Search adapters" />
        </div>
        {narrowed && (
          <div className="flex justify-between pt-1.5 text-[11px] text-gray-400">
            <span>
              {shownCount} of {items.length}
            </span>
            <button type="button" onClick={() => setQuery('')} className="cursor-pointer text-gray-500 hover:text-gray-700">
              Clear
            </button>
          </div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto py-1.5">
        {shownCount === 0 ? (
          <div className="px-4 py-6 text-center text-[13px] text-gray-400">No adapters match</div>
        ) : (
          <>
            <Group title="Built in" items={groups.builtIn} selectedSlug={selectedSlug} />
            <Group title="Installed by your team" items={groups.team} selectedSlug={selectedSlug} />
          </>
        )}
      </div>
    </div>
  );
}
