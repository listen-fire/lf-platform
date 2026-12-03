'use client';

// One adapter's detail pane. It reads the server; a hidden or unknown adapter
// answers null and shows "Not found".

import { useState, type ReactNode } from 'react';

import { trpc } from '@/lib/trpc';
import { Badge, Button } from '@/components/ui';
import { CodeSnippet } from '@/components/code-snippet';
import { ServiceIcon } from '@/components/service-icon';
import { CredentialForm } from '@/components/credentials/credential-form';
import { PaneBody } from '@/components/credentials/credential-detail';
import { PaneMessage } from '@/components/credentials/credential-pane';
import { Card, Row, SkeletonPane } from '@/components/credentials/detail-sections';
import { ManageModule } from '@/components/modules/manage-module';

import type { AdapterDetail } from './adapter-items';
import { adapterIconType } from './adapter-list';

function fetchedDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function Names({ names, empty = 'None' }: { names: string[]; empty?: string }) {
  return names.length === 0 ? (
    <span className="text-gray-400">{empty}</span>
  ) : (
    <div className="flex min-w-0 flex-wrap gap-1.5">
      {names.map((name) => (
        <span key={name} className="font-mono text-[12px] text-gray-700">
          {name}
        </span>
      ))}
    </div>
  );
}

export function AdapterDetailView({ detail, onConnect, manage }: { detail: AdapterDetail; onConnect?: () => void; manage?: ReactNode }) {
  return (
    <PaneBody>
      <div className="mb-[18px] flex flex-wrap items-center gap-3.5">
        <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center self-center rounded-[11px] bg-gray-100 text-gray-600 @[460px]:h-12 @[460px]:w-12">
          <ServiceIcon type={adapterIconType(detail.slug)} className="h-6 w-6" />
        </div>
        <div className="min-w-[8rem] flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[15px] font-semibold text-gray-900 @[460px]:text-[17px]">{detail.name}</span>
            {detail.state === 'invalid' && <Badge tone="amber">Can&apos;t be read</Badge>}
          </div>
          <div className="mt-0.5 text-gray-500">{detail.description}</div>
        </div>
      </div>

      <Card>
        <Row label="Starts automations when">
          {detail.triggers.length === 0 ? <span className="text-gray-400">Nothing</span> : <Names names={detail.triggers} />}
        </Row>
        <Row label="Can do">
          {detail.actions.length === 0 ? <span className="text-gray-400">Nothing</span> : <Names names={detail.actions} />}
        </Row>
        <Row label="From">{detail.origin === 'team' ? 'Added by your team' : 'Bundled with Listen-Fire'}</Row>
      </Card>

      <Card>
        <Row
          label="Your connections"
          end={
            detail.connectRef !== null &&
            onConnect !== undefined && (
              <Button type="button" size="sm" onClick={onConnect}>
                Connect
              </Button>
            )
          }
        >
          <Names names={detail.connections} empty="None yet" />
        </Row>
      </Card>

      <Card>
        <Row label="In a program">
          {detail.connectLine !== null ? (
            <CodeSnippet code={detail.connectLine} />
          ) : (
            <span className="text-gray-500">{detail.connectLineMissing ?? 'No connect line'}</span>
          )}
        </Row>
      </Card>

      {detail.team !== null && (
        <Card>
          <Row label="Server">
            <span className="min-w-0 break-all font-mono text-[12px] text-gray-700">{detail.team.baseUrl}</span>
          </Row>
          <Row label="Read from its server">
            {detail.team.fetchedAt === null ? (
              <span className="text-gray-500">Typed by hand; never read from its server</span>
            ) : (
              fetchedDate(detail.team.fetchedAt)
            )}
          </Row>
          {detail.team.invalidReason !== null && (
            <Row label="Problem">
              <span className="text-amber-700">{detail.team.invalidReason}</span>
            </Row>
          )}
          {manage !== undefined && <Row label="Manage">{manage}</Row>}
        </Card>
      )}
    </PaneBody>
  );
}

export function AdapterPane({ slug }: { slug: string }) {
  const { data, error } = trpc.views.adapters.get.useQuery({ slug }, { enabled: slug !== '' });
  const { data: listed } = trpc.views.adapters.list.useQuery();
  const [connecting, setConnecting] = useState(false);

  if (slug === '') return <PaneMessage text="Not found" />;
  if (error) return <PaneMessage text="Couldn't load this adapter" />;
  if (data === undefined) return <SkeletonPane />;
  if (data === null) return <PaneMessage text="Not found" />;

  return (
    <>
      <AdapterDetailView
        detail={data}
        onConnect={() => setConnecting(true)}
        manage={data.team !== null && listed?.mayManage === true ? <ManageModule slug={data.slug} backTo="/adapters" /> : undefined}
      />
      {data.connectRef !== null && (
        <CredentialForm open={connecting} onClose={() => setConnecting(false)} initial={data.connectRef} />
      )}
    </>
  );
}
