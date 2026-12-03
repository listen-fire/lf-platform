'use client';

// The Plugins page: the list of packages beside one package's detail. With no
// address naming one, a wide screen shows the first package and a phone the
// list alone.

import { useState } from 'react';
import Link from 'next/link';

import { trpc } from '@/lib/trpc';
import { usePageTitle } from '@/components/page-title';
import { ListDetailLayout } from '@/components/list-detail/list-detail-layout';
import { SkeletonPane } from '@/components/credentials/detail-sections';
import { Button } from '@/components/ui';
import { AddYourOwnDialog } from '@/components/modules/add-your-own-dialog';

import { PluginList } from './plugin-list';
import { PluginPane } from './plugin-pane';
import { addressOf, sortedPlugins, type PluginAddress } from './plugin-items';

/** `chosen` is the package (and module, for a team's) whose address this is; null at `/plugins`. */
export function PluginsLayout({ chosen }: { chosen: PluginAddress | null }) {
  usePageTitle('Plugins — Listen-Fire');
  const { data } = trpc.views.plugins.list.useQuery();
  const [adding, setAdding] = useState(false);

  const first = data === undefined ? undefined : sortedPlugins(data.packages)[0];
  const shown = chosen ?? (first === undefined ? null : addressOf(first));

  return (
    <ListDetailLayout
      title="Plugins"
      actions={
        <>
          <Link href="/library?book=plugin-authoring" className="text-[12px] font-medium text-gray-600 hover:text-gray-900">
          How to build one
        </Link>
          {data?.mayManage === true && (
            <>
              <Button type="button" size="sm" onClick={() => setAdding(true)}>
                Add your own
              </Button>
              <AddYourOwnDialog open={adding} onClose={() => setAdding(false)} from="plugins" mcpAvailable={false} mayManage />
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
          <PluginList items={data.packages} selected={shown} />
        )
      }
      pane={shown === null ? data === undefined && <SkeletonPane /> : <PluginPane key={`${shown.package}/${shown.slug ?? ''}`} address={shown} />}
      onItem={chosen !== null}
      back={{ href: '/plugins', label: 'Plugins' }}
    />
  );
}
