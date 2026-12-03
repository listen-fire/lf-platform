'use client';

// The ⋯ menu in a detail pane's header: the rare actions that do not need a
// button of their own. One component for credentials and installed modules.

import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

import { Button } from '@/components/ui';

export interface MoreMenuItem {
  label: string;
  icon: React.ReactNode;
  onSelect: () => void;
  danger?: boolean;
}

export function MoreMenu({ items, note }: { items: MoreMenuItem[]; note?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (!(e.target instanceof Node) || ref.current?.contains(e.target)) return;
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
        aria-label="More"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className="!px-1.5"
      >
        <MoreHorizontal className="h-4 w-4" />
      </Button>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-1 w-max min-w-[160px] max-w-[min(280px,calc(100vw-32px))] overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
          {note !== undefined && <p className="px-3 py-1.5 text-[12px] text-gray-500">{note}</p>}
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={`flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left text-[13px] ${
                item.danger === true ? 'text-red-600 hover:bg-red-50' : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              {item.icon}
              <span className="min-w-0 truncate">{item.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
