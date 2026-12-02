'use client';

import { useEffect, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';

import { Button } from '@/components/ui';
import { Select, type SelectOption } from '@/components/select';

import { activeFilterCount, NO_FILTERS, type ConnectHow, type Filters, type Users } from './list-filter';

const ANY = '';

const HOW_OPTIONS: { label: string; value: ConnectHow }[] = [
  { label: 'Sign-in', value: 'sign-in' },
  { label: 'Key', value: 'key' },
  { label: 'Built in', value: 'built-in' },
  { label: 'Made for you', value: 'made-by-listen-fire' },
];

const USERS_OPTIONS: { label: string; value: Users['kind'] }[] = [
  { label: 'Team', value: 'team' },
  { label: 'Only you', value: 'only-you' },
  { label: 'Some people', value: 'people' },
  { label: 'Not you', value: 'not-you' },
];

function withAny(options: readonly SelectOption[]): SelectOption[] {
  return [{ label: 'Any', value: ANY }, ...options];
}

function FilterField({ label, ...select }: { label: string } & React.ComponentProps<typeof Select>) {
  return (
    <label className="mb-2.5 block">
      <span className="mb-1 block text-[11px] text-gray-500">{label}</span>
      <Select {...select} size="sm" searchable={false} ariaLabel={label} />
    </label>
  );
}

export function FilterPopover({
  filters,
  onChange,
  anyLocked,
}: {
  filters: Filters;
  onChange: (filters: Filters) => void;
  /** "Not you" is offered only when the list holds a row the viewer may not use. */
  anyLocked: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const count = activeFilterCount(filters);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      const root = ref.current;
      if (!root || !(e.target instanceof Node) || root.contains(e.target)) return;
      // An open dropdown is portaled out of the popover; its own handler closes it, and this click is not a dismissal.
      if (root.querySelector('[aria-expanded="true"]')) return;
      setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <Button
        type="button"
        size="sm"
        aria-label="Filter"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className="relative !px-1.5 !py-1.5"
      >
        <SlidersHorizontal className="h-4 w-4" />
        {count > 0 && (
          <span className="absolute -right-1.5 -top-1.5 rounded-full bg-primary-600 px-1 text-[10px] leading-[15px] text-white">
            {count}
          </span>
        )}
      </Button>
      {open && (
        <div className="absolute right-0 top-full z-10 mt-1.5 w-[250px] rounded-[10px] border border-gray-200 bg-white p-3 shadow-lg">
          <FilterField
            label="How it connects"
            value={filters.how ?? ANY}
            options={withAny(HOW_OPTIONS)}
            onChange={(value) => onChange({ ...filters, how: HOW_OPTIONS.find((o) => o.value === value)?.value ?? null })}
          />
          <FilterField
            label="Who may use it"
            value={filters.users ?? ANY}
            options={withAny(anyLocked ? USERS_OPTIONS : USERS_OPTIONS.filter((o) => o.value !== 'not-you'))}
            onChange={(value) => onChange({ ...filters, users: USERS_OPTIONS.find((o) => o.value === value)?.value ?? null })}
          />
          <div className="flex justify-end">
            <Button type="button" size="sm" onClick={() => onChange(NO_FILTERS)}>
              Clear
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
