'use client';

// The list column beside one item's detail pane, shared by the pages that
// list things (Credentials, Adapters, Plugins). From 720px up both show.
// Below 720px one column shows: the page's own address is the list alone, and
// an item's address is its pane alone, with a way back to the list.

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';

import { Button, PageHeader } from '@/components/ui';

export function ListDetailLayout({
  title,
  actions,
  list,
  pane,
  onItem,
  back,
}: {
  title: string;
  actions: ReactNode;
  list: ReactNode;
  pane: ReactNode;
  /** The address names an item, so on a phone the pane shows instead of the list. */
  onItem: boolean;
  back: { href: string; label: string };
}) {
  const router = useRouter();
  return (
    <div className="flex h-full flex-col">
      <PageHeader title={title} actions={actions} />
      <div className="flex min-h-0 flex-1">
        <div
          className={`min-h-0 w-full flex-col min-[720px]:flex min-[720px]:w-[330px] min-[720px]:shrink-0 min-[720px]:border-r min-[720px]:border-gray-100 ${
            // On a phone the list alone shows nothing as chosen.
            onItem ? 'hidden' : 'flex max-[720px]:[&_[aria-current=true]]:bg-transparent'
          }`}
        >
          {list}
        </div>
        <div className={`min-w-0 flex-1 overflow-y-auto ${onItem ? 'block' : 'hidden min-[720px]:block'}`}>
          {onItem && (
            <div className="px-3.5 pt-3.5 min-[720px]:hidden">
              <Button type="button" size="sm" onClick={() => router.push(back.href)}>
                <ChevronLeft className="h-3.5 w-3.5" />
                {back.label}
              </Button>
            </div>
          )}
          {pane}
        </div>
      </div>
    </div>
  );
}
