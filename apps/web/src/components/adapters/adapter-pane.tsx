'use client';

// One adapter's page, a reader's reference: what it is, how an automation
// uses it (with the credential it reads through), what it offers, what uses
// it, and where a server is served from. A hidden or unknown adapter answers
// null and shows "Not found".

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Info, Server, Trash2, Workflow } from 'lucide-react';

import { trpc } from '@/lib/trpc';
import { Badge } from '@/components/ui';
import { CredentialForm } from '@/components/credentials/credential-form';
import { PaneBody } from '@/components/credentials/credential-detail';
import { PaneMessage } from '@/components/credentials/credential-pane';
import { SkeletonPane } from '@/components/credentials/detail-sections';
import { MoreMenu } from '@/components/list-detail/more-menu';
import { ManageModule } from '@/components/modules/manage-module';

import {
  addedLine,
  connectLineFor,
  credentialPrefill,
  firstSentence,
  mcpRemainingNote,
  pickedCredential,
  saysMore,
  type AdapterDetail,
  type DescriptionState,
} from './adapter-items';
import { OfferSections } from './adapter-offer-sections';
import { Section } from './adapter-section';
import { UseSection } from './adapter-use-section';
import { RemoveMcpServerDialog } from './remove-mcp-server-dialog';

function lastReadDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const BODY = 'm-0 text-[14px] leading-relaxed @[460px]:text-[15px]';

function Header({ detail, menu }: { detail: AdapterDetail; menu?: ReactNode }) {
  const summary = firstSentence(detail.description);
  return (
    <header className="flex items-start gap-3">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="m-0 min-w-0 text-[20px] font-semibold text-gray-900 [overflow-wrap:anywhere] @[460px]:text-[26px]">{detail.name}</h1>
          <span className="text-[13px] text-gray-500">{addedLine(detail)}</span>
          {detail.state === 'invalid' && <Badge tone="amber">Can&apos;t be read</Badge>}
        </div>
        {summary !== '' && <p className={`${BODY} text-gray-500`}>{summary}</p>}
      </div>
      {menu !== undefined && <div className="shrink-0">{menu}</div>}
    </header>
  );
}

function ServerSection({ server }: { server: NonNullable<AdapterDetail['server']> }) {
  return (
    <Section icon={Server} title="Server">
      <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[14px]">
        <dt className="text-gray-500">Address</dt>
        <dd className="m-0 break-all font-mono text-[13px] text-gray-900">{server.address}</dd>
        {server.lastRead !== null && (
          <>
            <dt className="text-gray-500">Last read</dt>
            <dd className="m-0 text-gray-900">{lastReadDate(server.lastRead)}</dd>
          </>
        )}
        {server.problem !== null && (
          <>
            <dt className="text-gray-500">Problem</dt>
            <dd className="m-0 text-amber-700">{server.problem}</dd>
          </>
        )}
      </dl>
    </Section>
  );
}

export function AdapterDetailView({
  detail,
  description,
  pickedCredentialId = null,
  onPickCredential,
  menu,
  onAddCredential,
}: {
  detail: AdapterDetail;
  description: DescriptionState;
  pickedCredentialId?: string | null;
  onPickCredential?: (id: string) => void;
  menu?: ReactNode;
  onAddCredential?: () => void;
}) {
  // A deployment that offers no way to connect this adapter has no form to open.
  const addCredential = detail.connectRef !== null ? onAddCredential : undefined;
  const picked = pickedCredential(detail.credentials, pickedCredentialId);
  const listenExample =
    detail.use.kind === 'listen' && description?.status === 'ready' && description.value.state === 'catalog' ? description.value.listenExample : null;
  return (
    <PaneBody>
      <div className="flex max-w-[760px] flex-col gap-7 @[460px]:gap-10">
        <Header detail={detail} menu={menu} />

        <UseSection
          line={connectLineFor(detail, picked)}
          listenExample={listenExample}
          credentials={detail.credentials ?? []}
          picked={picked}
          onPickCredential={onPickCredential}
          onAddCredential={addCredential}
        />

        {description !== null && <OfferSections detail={detail} description={description} onAddCredential={addCredential} />}

        {detail.usedBy.length > 0 && (
          <Section icon={Workflow} title="Used by">
            <ul className={`${BODY} flex list-none flex-wrap p-0 [overflow-wrap:anywhere]`}>
              {detail.usedBy.map((automation) => (
                <li key={automation.id} className="min-w-0 before:mx-1.5 before:text-gray-500 before:content-['·'] first:before:hidden">
                  <Link href={`/movements/${encodeURIComponent(automation.id)}`} className="text-primary-700 hover:underline">
                    {automation.name}
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {detail.server !== null && <ServerSection server={detail.server} />}

        {saysMore(detail.description) && (
          <Section icon={Info} title={`About ${detail.name}`}>
            <p className={`${BODY} whitespace-pre-line text-gray-700`}>{detail.description}</p>
          </Section>
        )}
      </div>
    </PaneBody>
  );
}

function RemoveMcpMenu({ detail, serverId, credentialCount }: { detail: AdapterDetail; serverId: string; credentialCount: number }) {
  const utils = trpc.useUtils();
  const router = useRouter();
  const [removing, setRemoving] = useState(false);
  return (
    <>
      {credentialCount === 0 ? (
        <MoreMenu items={[{ label: 'Remove', icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => setRemoving(true) }]} />
      ) : (
        <MoreMenu items={[]} note={mcpRemainingNote(credentialCount)} />
      )}
      <RemoveMcpServerDialog
        open={removing}
        onClose={() => setRemoving(false)}
        name={detail.name}
        serverId={serverId}
        onRemoved={() => {
          void utils.views.adapters.invalidate();
          // The server is gone: its pane would only say "Not found".
          router.push('/adapters');
        }}
      />
    </>
  );
}

export function AdapterPane({ slug }: { slug: string }) {
  const { data, error } = trpc.views.adapters.get.useQuery({ slug }, { enabled: slug !== '' });
  const { data: listed } = trpc.views.adapters.list.useQuery();
  const utils = trpc.useUtils();
  const [adding, setAdding] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = pickedCredential(data?.credentials ?? null, pickedId);
  // Each credential has its own description; the picked one is asked for by id.
  const live = trpc.views.adapters.describe.useQuery(
    { slug, ...(picked !== null ? { credentialId: picked.id } : {}) },
    { enabled: data?.state === 'ready', retry: false, refetchOnWindowFocus: false },
  );

  if (slug === '') return <PaneMessage text="Not found" />;
  if (error) return <PaneMessage text="Couldn't load this adapter" />;
  if (data === undefined) return <SkeletonPane />;
  if (data === null) return <PaneMessage text="Not found" />;

  const description: DescriptionState = (() => {
    if (data.state !== 'ready') return null;
    if (live.isError || live.data === null) return { status: 'error' };
    if (live.data === undefined) return { status: 'loading' };
    return { status: 'ready', value: live.data };
  })();
  const mayManage = listed?.mayManage === true;
  const menu = (() => {
    if (!mayManage) return undefined;
    if (data.kind === 'server') return <ManageModule slug={data.slug} backTo="/adapters" />;
    if (data.kind === 'mcp' && data.mcp !== null) {
      return <RemoveMcpMenu detail={data} serverId={data.mcp.serverId} credentialCount={data.mcp.credentialCount} />;
    }
    return undefined;
  })();

  return (
    <>
      <AdapterDetailView
        detail={data}
        description={description}
        pickedCredentialId={pickedId}
        onPickCredential={setPickedId}
        menu={menu}
        onAddCredential={() => setAdding(true)}
      />
      {data.connectRef !== null && (
        <CredentialForm
          open={adding}
          onClose={() => setAdding(false)}
          initial={data.connectRef}
          prefill={credentialPrefill(data)}
          onSaved={() => void utils.views.adapters.invalidate()}
        />
      )}
    </>
  );
}
