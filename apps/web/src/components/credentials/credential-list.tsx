'use client';

import { useMemo, useState } from 'react';

import { ListSearch } from '@/components/list-detail/list-search';
import { CredentialRow } from './credential-row';
import { FilterPopover } from './filter-popover';
import {
  activeFilterCount,
  hasLockedRow,
  listItems,
  matchesFilters,
  matchesSearch,
  NO_FILTERS,
  type Filters,
  type ListItem,
  type ListOutput,
} from './list-filter';

function itemId(item: ListItem): string {
  return item.kind === 'credential' ? item.facts.id : item.facts.channel;
}

export function CredentialList({
  data,
  selectedId,
  hrefFor,
}: {
  data: ListOutput;
  selectedId: string | null;
  hrefFor: (item: ListItem) => string;
}) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const items = useMemo(() => listItems(data), [data]);
  const shown = useMemo(
    () => items.filter((item) => matchesSearch(item, query) && matchesFilters(item, filters)),
    [items, query, filters],
  );
  const narrowed = query.trim() !== '' || activeFilterCount(filters) > 0;

  function clear() {
    setQuery('');
    setFilters(NO_FILTERS);
  }

  return (
    <div className="flex min-h-0 flex-col">
      <div className="border-b border-gray-50 px-3 pb-1.5 pt-2.5">
        <div className="flex gap-1.5">
          <ListSearch
            value={query}
            onChange={setQuery}
            placeholder="Search name, system, account, person"
            label="Search credentials"
          />
          <FilterPopover filters={filters} onChange={setFilters} anyLocked={hasLockedRow(items)} />
        </div>
        {narrowed && (
          <div className="flex justify-between pt-1.5 text-[11px] text-gray-400">
            <span>
              {shown.length} of {items.length}
            </span>
            <button type="button" onClick={clear} className="cursor-pointer text-gray-500 hover:text-gray-700">
              Clear
            </button>
          </div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto py-1.5">
        {shown.length === 0 ? (
          <div className="px-4 py-6 text-center text-[13px] text-gray-400">No credentials match</div>
        ) : (
          shown.map((item) => (
            <CredentialRow key={itemId(item)} item={item} selected={itemId(item) === selectedId} href={hrefFor(item)} />
          ))
        )}
      </div>
    </div>
  );
}
