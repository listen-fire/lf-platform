'use client';

// One adapter's detail pane, a reader's reference: what it is, how an
// automation uses it, which credentials it has, what uses it, and where a
// server is served from. A hidden or unknown adapter answers null and shows
// "Not found".

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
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

import { addedLine, mcpRemainingNote, type AdapterDetail } from './adapter-items';
import { adapterIconType } from './adapter-list';
import { RemoveMcpServerDialog } from './remove-mcp-server-dialog';

function lastReadDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const CHIP = 'rounded-md bg-gray-50 px-2 py-0.5 text-[12px] text-gray-700 hover:bg-gray-100';

export function AdapterDetailView({
  detail,
  menu,
  onAddCredential,
}: {
  detail: AdapterDetail;
  menu?: ReactNode;
  onAddCredential?: () => void;
}) {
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

      {detail.use.kind === 'connect' && (
        <Card>
          <Row label="Use it in an automation" end={<CopyButton text={detail.use.line} />}>
            <Code>{detail.use.line}</Code>
          </Row>
        </Card>
      )}

      {detail.credentials !== null && (
        <Card>
          <Row
            label="Credentials"
            end={
              detail.connectRef !== null &&
              onAddCredential !== undefined && (
                <Button type="button" size="sm" onClick={onAddCredential}>
                  Add credential
                </Button>
              )
            }
          >
            {detail.credentials.length === 0 ? (
              <span className="text-gray-400">None yet</span>
            ) : (
              <div className="flex min-w-0 flex-wrap gap-1.5">
                {detail.credentials.map((credential) => (
                  <Link key={credential.id} href={`/credentials/${encodeURIComponent(credential.id)}`} className={`${CHIP} font-mono`}>
                    {credential.name}
                  </Link>
                ))}
              </div>
            )}
          </Row>
        </Card>
      )}

      {detail.usedBy.length > 0 && (
        <Card>
          <Row label="Used by">
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {detail.usedBy.map((automation) => (
                <Link key={automation.id} href={`/movements/${encodeURIComponent(automation.id)}`} className={CHIP}>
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
        onRemoved={() => void utils.views.adapters.invalidate()}
      />
    </>
  );
}

export function AdapterPane({ slug }: { slug: string }) {
  const { data, error } = trpc.views.adapters.get.useQuery({ slug }, { enabled: slug !== '' });
  const { data: listed } = trpc.views.adapters.list.useQuery();
  const utils = trpc.useUtils();
  const [adding, setAdding] = useState(false);

  if (slug === '') return <PaneMessage text="Not found" />;
  if (error) return <PaneMessage text="Couldn't load this adapter" />;
  if (data === undefined) return <SkeletonPane />;
  if (data === null) return <PaneMessage text="Not found" />;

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
      <AdapterDetailView detail={data} menu={menu} onAddCredential={() => setAdding(true)} />
      {data.connectRef !== null && (
        <CredentialForm
          open={adding}
          onClose={() => setAdding(false)}
          initial={data.connectRef}
          // The server's stored address has no query string, so the person types only their token.
          {...(data.kind === 'mcp' && data.server !== null ? { prefill: { url: data.server.address } } : {})}
          onSaved={() => void utils.views.adapters.invalidate()}
        />
      )}
    </>
  );
}
