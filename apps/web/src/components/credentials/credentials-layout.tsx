'use client';

// The Credentials page: the list column beside one item's detail pane. From
// 720px up both show, and with no item chosen the pane shows the list's first.
// Below 720px one column shows: `/credentials` is the list alone, and an
// item's own address is its pane alone, with a way back to the list.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Plus } from 'lucide-react';

import { trpc } from '@/lib/trpc';
import { usePageTitle } from '@/components/page-title';
import { Button, PageHeader } from '@/components/ui';
import { IntegrationModal } from '@/components/integrations/integration-modal';

import { CredentialList } from './credential-list';
import { BuiltInPane, CredentialPane, PaneMessage } from './credential-pane';
import { SkeletonPane } from './detail-sections';
import { listItems, type ListItem } from './list-filter';
import type { BuiltInDetail } from './credential-detail';

/** The item an address names; `not-found` for an address that names none. */
export type Chosen =
  | { kind: 'credential'; id: string }
  | { kind: 'built-in'; channel: BuiltInDetail['channel'] }
  | { kind: 'not-found' };

function hrefFor(item: ListItem): string {
  return item.kind === 'credential' ? `/credentials/${item.facts.id}` : `/credentials/builtin/${item.facts.channel}`;
}

function chosenOf(item: ListItem): Chosen {
  return item.kind === 'credential' ? { kind: 'credential', id: item.facts.id } : { kind: 'built-in', channel: item.facts.channel };
}

function chosenId(chosen: Chosen): string | null {
  switch (chosen.kind) {
    case 'credential':
      return chosen.id;
    case 'built-in':
      return chosen.channel;
    case 'not-found':
      return null;
    default: {
      const unreachable: never = chosen;
      return unreachable;
    }
  }
}

function Pane({ chosen }: { chosen: Chosen }) {
  switch (chosen.kind) {
    case 'credential':
      return <CredentialPane key={chosen.id} id={chosen.id} />;
    case 'built-in':
      return <BuiltInPane key={chosen.channel} channel={chosen.channel} />;
    case 'not-found':
      return <PaneMessage text="Not found" />;
    default: {
      const unreachable: never = chosen;
      return unreachable;
    }
  }
}

/** `chosen` is the item whose address this is; null at `/credentials`. */
export function CredentialsLayout({ chosen }: { chosen: Chosen | null }) {
  usePageTitle('Credentials — Listen-Fire');
  const router = useRouter();
  const utils = trpc.useUtils();
  const { data } = trpc.views.credentials.list.useQuery();
  const [adding, setAdding] = useState(false);

  const first = data === undefined ? undefined : listItems(data)[0];
  const shown = chosen ?? (first === undefined ? null : chosenOf(first));
  const onItem = chosen !== null;

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Credentials"
        actions={
          <Button variant="primary" size="sm" onClick={() => setAdding(true)}>
            <Plus className="h-3.5 w-3.5" />
            New credential
          </Button>
        }
      />
      <div className="flex min-h-0 flex-1">
        <div
          className={`min-h-0 w-full flex-col min-[720px]:flex min-[720px]:w-[330px] min-[720px]:shrink-0 min-[720px]:border-r min-[720px]:border-gray-100 ${
            // On a phone the list alone shows nothing as chosen.
            onItem ? 'hidden' : 'flex max-[720px]:[&_[aria-current=true]]:bg-transparent'
          }`}
        >
          {data === undefined ? (
            <div className="space-y-2 p-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-[60px] animate-pulse rounded-lg bg-gray-50" />
              ))}
            </div>
          ) : (
            <CredentialList data={data} selectedId={shown === null ? null : chosenId(shown)} hrefFor={hrefFor} />
          )}
        </div>
        <div className={`min-w-0 flex-1 overflow-y-auto ${onItem ? 'block' : 'hidden min-[720px]:block'}`}>
          {onItem && (
            <div className="px-3.5 pt-3.5 min-[720px]:hidden">
              <Button type="button" size="sm" onClick={() => router.push('/credentials')}>
                <ChevronLeft className="h-3.5 w-3.5" />
                Credentials
              </Button>
            </div>
          )}
          {shown === null ? data === undefined && <SkeletonPane /> : <Pane chosen={shown} />}
        </div>
      </div>
      <IntegrationModal
        isOpen={adding}
        onClose={() => {
          setAdding(false);
          void utils.views.credentials.list.invalidate();
        }}
      />
    </div>
  );
}
