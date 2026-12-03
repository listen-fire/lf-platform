'use client';

// One package's detail pane. A hidden or unknown package answers null and
// shows "Not found".

import type { ReactNode } from 'react';
import { Puzzle } from 'lucide-react';

import { trpc } from '@/lib/trpc';
import { Badge } from '@/components/ui';
import { PaneBody } from '@/components/credentials/credential-detail';
import { PaneMessage } from '@/components/credentials/credential-pane';
import { Card, Code, CopyButton, Row, SkeletonPane } from '@/components/credentials/detail-sections';
import { ManageModule } from '@/components/modules/manage-module';

import { pluginAddedLine, skipNoteOf, type PluginAddress, type PluginDetail } from './plugin-items';

function lastReadDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function PluginEntry({ plugin }: { plugin: PluginDetail['plugins'][number] }) {
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3.5 pb-1 pt-[9px]">
        <Code>{plugin.signature}</Code>
        {plugin.priced && <Badge tone="amber">Costs money to run</Badge>}
        <span className="ml-auto">
          <CopyButton text={plugin.signature} />
        </span>
      </div>
      {plugin.description !== null && <div className="px-3.5 pb-2 text-gray-600">{plugin.description}</div>}
      {plugin.args.length > 0 && (
        <Row label="Arguments">
          <div className="flex min-w-0 flex-col gap-0.5">
            {plugin.args.map((arg) => (
              <span key={arg.name} className="font-mono text-[12px] text-gray-700">
                {arg.name}: {arg.type}
                {arg.required ? '' : ' (optional)'}
              </span>
            ))}
          </div>
        </Row>
      )}
      {plugin.output !== null && (
        <Row label="Gives back">
          <span className="font-mono text-[12px] text-gray-700">{plugin.output}</span>
        </Row>
      )}
    </Card>
  );
}

export function PluginDetailView({ detail, menu }: { detail: PluginDetail; menu?: ReactNode }) {
  const skip = skipNoteOf(detail);
  return (
    <PaneBody>
      <div className="mb-[18px] flex items-start gap-3.5">
        <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] bg-gray-100 text-gray-600 @[460px]:h-12 @[460px]:w-12">
          <Puzzle size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[15px] font-semibold text-gray-900 @[460px]:text-[17px]">{detail.package}</span>
            {skip !== null && (
              <span className="shrink-0">
                <Badge tone="amber">{skip.label}</Badge>
              </span>
            )}
          </div>
          {detail.description !== null && <div className="mt-0.5 text-gray-500">{detail.description}</div>}
          <div className="mt-0.5 text-[12px] text-gray-400">{pluginAddedLine(detail)}</div>
        </div>
        {menu !== undefined && <div className="shrink-0">{menu}</div>}
      </div>

      {skip !== null && (
        <Card>
          <Row label="Problem">
            <span className="text-amber-700">{skip.text}</span>
          </Row>
        </Card>
      )}

      <Card>
        <Row label="Use it in an automation" end={<CopyButton text={detail.importLine} />}>
          <Code>{detail.importLine}</Code>
        </Row>
      </Card>

      {detail.plugins.map((plugin) => (
        <PluginEntry key={plugin.call} plugin={plugin} />
      ))}

      {detail.team !== null && (
        <section>
          <h2 className="mb-2 px-0.5 text-[13px] font-medium text-gray-500">Server</h2>
          <Card>
          <Row label="Address">
            <span className="min-w-0 break-all font-mono text-[12px] text-gray-700">{detail.team.baseUrl}</span>
          </Row>
          {detail.team.fetchedAt !== null && <Row label="Last read">{lastReadDate(detail.team.fetchedAt)}</Row>}
          </Card>
        </section>
      )}
    </PaneBody>
  );
}

export function PluginPane({ address }: { address: PluginAddress }) {
  const { data: listed } = trpc.views.plugins.list.useQuery();
  const { data, error } = trpc.views.plugins.get.useQuery(
    { package: address.package, ...(address.slug === null ? {} : { slug: address.slug }) },
    { enabled: address.package !== '' },
  );

  if (address.package === '') return <PaneMessage text="Not found" />;
  if (error) return <PaneMessage text="Couldn't load this plugin package" />;
  if (data === undefined) return <SkeletonPane />;
  if (data === null) return <PaneMessage text="Not found" />;
  return (
    <PluginDetailView
      detail={data}
      menu={data.team !== null && listed?.mayManage === true ? <ManageModule slug={data.team.slug} backTo="/plugins" /> : undefined}
    />
  );
}
