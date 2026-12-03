'use client';

// The Adapters page: the list beside one adapter's detail. With no address
// naming one, a wide screen shows the first adapter and a phone the list alone.

import { useState } from 'react';
import Link from 'next/link';

import { trpc } from '@/lib/trpc';
import { usePageTitle } from '@/components/page-title';
import { ListDetailLayout } from '@/components/list-detail/list-detail-layout';
import { SkeletonPane } from '@/components/credentials/detail-sections';
import { Button } from '@/components/ui';
import { AddYourOwnDialog } from '@/components/modules/add-your-own-dialog';
import { addChoices } from '@/components/modules/add-your-own-steps';

import { AdapterList } from './adapter-list';
import { AdapterPane } from './adapter-pane';
import { groupedAdapters } from './adapter-items';

/** `chosen` is the slug whose address this is; null at `/adapters`. */
export function AdaptersLayout({ chosen }: { chosen: string | null }) {
  usePageTitle('Adapters — Listen-Fire');
  const { data } = trpc.views.adapters.list.useQuery();
  const [adding, setAdding] = useState(false);

  const groups = data === undefined ? undefined : groupedAdapters(data.items);
  // The list's own top entry, so the pane opens on what is first on screen.
  const first = groups === undefined ? undefined : [...groups.builtIn, ...groups.team][0];
  const shown = chosen ?? first?.slug ?? null;

  return (
    <ListDetailLayout
      title="Adapters"
      actions={
        <>
          <Link href="/library?book=adapter-authoring" className="text-[12px] font-medium text-gray-600 hover:text-gray-900">
          How to build one
        </Link>
          {data !== undefined && addChoices({ mcpAvailable: data.mcpAvailable, mayManage: data.mayManage }).length > 0 && (
            <>
              <Button type="button" size="sm" onClick={() => setAdding(true)}>
                Add your own
              </Button>
              <AddYourOwnDialog open={adding} onClose={() => setAdding(false)} from="adapters" mcpAvailable={data.mcpAvailable} mayManage={data.mayManage} />
            </>
          )}
        </>
      }
      list={
        data === undefined ? (
          <div className="space-y-2 p-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[60px] animate-pulse rounded-lg bg-gray-50" />
            ))}
          </div>
        ) : (
          <AdapterList items={data.items} selectedSlug={shown} />
        )
      }
      pane={shown === null ? data === undefined && <SkeletonPane /> : <AdapterPane key={shown} slug={shown} />}
      onItem={chosen !== null}
      back={{ href: '/adapters', label: 'Adapters' }}
    />
  );
}
