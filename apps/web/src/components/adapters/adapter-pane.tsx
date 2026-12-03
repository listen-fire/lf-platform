'use client';

// One adapter's detail pane, a reader's reference: what it is, how an
// automation uses it, which credentials it has, what uses it, and where a
// server is served from. A hidden or unknown adapter answers null and shows
// "Not found".

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';

import { trpc } from '@/lib/trpc';
import { Badge, Button } from '@/components/ui';
import { ServiceIcon } from '@/components/service-icon';
import { CredentialForm } from '@/components/credentials/credential-form';
import { PaneBody } from '@/components/credentials/credential-detail';
import { PaneMessage } from '@/components/credentials/credential-pane';
import { Card, Code, CopyButton, Row, SkeletonPane } from '@/components/credentials/detail-sections';
import { MoreMenu } from '@/components/list-detail/more-menu';
import { ManageModule } from '@/components/modules/manage-module';

import {
  addedLine,
  connectLineFor,
  credentialPrefill,
  mcpRemainingNote,
  pickedCredential,
  type AdapterDetail,
  type DescriptionState,
} from './adapter-items';
import { OfferSections } from './adapter-offer-sections';
import { adapterIconType } from './adapter-list';
import { RemoveMcpServerDialog } from './remove-mcp-server-dialog';

function lastReadDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

// A long name is cut to its card's width; the whole name is on hover.
const CHIP = 'min-w-0 max-w-full truncate rounded-md bg-gray-50 px-2 py-0.5 text-[12px] text-gray-700 hover:bg-gray-100';

/** "What [credential] can see": a menu among several credentials, the one's name when there is only one. */
function CredentialHeading({
  credentials,
  pickedId,
  onPick,
}: {
  credentials: { id: string; name: string }[];
  pickedId: string;
  onPick?: (id: string) => void;
}) {
  const single = credentials.length === 1 ? credentials[0] : undefined;
  return (
    <div className="mb-2 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 px-0.5 text-[13px] text-gray-500">
      <span>What</span>
      {single !== undefined ? (
        <span className="min-w-0 max-w-full truncate font-mono text-gray-800">{single.name}</span>
      ) : (
        <select
          aria-label="Credential"
          value={pickedId}
          onChange={(event) => onPick?.(event.target.value)}
          className="min-w-0 max-w-[min(100%,16rem)] truncate rounded-md border border-gray-200 bg-white py-0.5 pl-1.5 pr-1 font-mono text-[12px] text-gray-800"
        >
          {credentials.map((credential) => (
            <option key={credential.id} value={credential.id}>
              {credential.name}
            </option>
          ))}
        </select>
      )}
      <span>can see</span>
    </div>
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
  const canAdd = detail.connectRef !== null && onAddCredential !== undefined;
  const picked = pickedCredential(detail.credentials, pickedCredentialId);
  const connectLine = connectLineFor(detail, picked);
  const listenExample =
    detail.use.kind === 'listen' && description?.status === 'ready' && description.value.state === 'catalog' ? description.value.listenExample : null;
  return (
    <PaneBody>
      <div className="mb-[18px] flex items-start gap-3.5">
        <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-gray-100 text-gray-600 @[460px]:h-12 @[460px]:w-12">
          <ServiceIcon type={adapterIconType(detail)} className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[15px] font-semibold text-gray-900 @[460px]:text-[17px]">{detail.name}</span>
            {detail.state === 'invalid' && (
              <span className="shrink-0">
                <Badge tone="amber">Can&apos;t be read</Badge>
              </span>
            )}
          </div>
          {detail.description !== '' && <div className="mt-0.5 text-gray-500">{detail.description}</div>}
          <div className="mt-0.5 text-[12px] text-gray-400">{addedLine(detail)}</div>
        </div>
        {menu !== undefined && <div className="shrink-0">{menu}</div>}
      </div>

      {connectLine !== null && (
        <Card>
          <Row label="Use it in an automation" end={<CopyButton text={connectLine} />}>
            <Code>{connectLine}</Code>
          </Row>
        </Card>
      )}

      {listenExample !== null && (
        <Card>
          <Row label="Use it in an automation" end={<CopyButton text={listenExample} />}>
            <Code>{listenExample}</Code>
          </Row>
        </Card>
      )}

      {detail.credentials !== null && (detail.credentials.length > 0 || canAdd) && (
        <Card>
          <Row
            label="Credentials"
            end={
              canAdd && (
                <Button type="button" size="sm" onClick={onAddCredential}>
                  Add credential
                </Button>
              )
            }
          >
            {detail.credentials.length > 0 && (
              <div className="flex min-w-0 max-w-full flex-wrap gap-1.5">
                {detail.credentials.map((credential) => (
                  <Link key={credential.id} href={`/credentials/${encodeURIComponent(credential.id)}`} title={credential.name} className={`${CHIP} font-mono`}>
                    {credential.name}
                  </Link>
                ))}
              </div>
            )}
          </Row>
        </Card>
      )}

      {description !== null && (
        <>
          {picked !== null && <CredentialHeading credentials={detail.credentials ?? []} pickedId={picked.id} onPick={onPickCredential} />}
          <OfferSections detail={detail} description={description} />
        </>
      )}

      {detail.usedBy.length > 0 && (
        <Card>
          <Row label="Used by">
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {detail.usedBy.map((automation) => (
                <Link key={automation.id} href={`/movements/${encodeURIComponent(automation.id)}`} title={automation.name} className={CHIP}>
                  {automation.name}
                </Link>
              ))}
            </div>
          </Row>
        </Card>
      )}

      {detail.server !== null && (
        <Card>
          <Row label="Address">
            <span className="min-w-0 break-all font-mono text-[12px] text-gray-700">{detail.server.address}</span>
          </Row>
          {detail.server.lastRead !== null && <Row label="Last read">{lastReadDate(detail.server.lastRead)}</Row>}
          {detail.server.problem !== null && (
            <Row label="Problem">
              <span className="text-amber-700">{detail.server.problem}</span>
            </Row>
          )}
        </Card>
      )}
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
