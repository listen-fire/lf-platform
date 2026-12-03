'use client';

// One package's detail pane. A hidden or unknown package answers null and
// shows "Not found".

import type { ReactNode } from 'react';
import { Puzzle } from 'lucide-react';

import { trpc } from '@/lib/trpc';
import { Badge } from '@/components/ui';
import { CodeSnippet } from '@/components/code-snippet';
import { PaneBody } from '@/components/credentials/credential-detail';
import { PaneMessage } from '@/components/credentials/credential-pane';
import { Card, Row, SkeletonPane } from '@/components/credentials/detail-sections';
import { ManageModule } from '@/components/modules/manage-module';

import { skipNoteOf, type PluginAddress, type PluginDetail } from './plugin-items';

function fetchedDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function PluginEntry({ plugin }: { plugin: PluginDetail['plugins'][number] }) {
  return (
    <Card>
      <Row label={<span className="font-mono text-[12px] text-gray-900">{plugin.call}</span>} end={plugin.priced && <Badge tone="amber">Costs money to run</Badge>}>
        {plugin.description !== null && <div className="text-gray-600">{plugin.description}</div>}
      </Row>
      <Row label="Arguments">
        {plugin.args.length === 0 ? (
          <span className="text-gray-400">None</span>
        ) : (
          <div className="flex min-w-0 flex-col gap-0.5">
            {plugin.args.map((arg) => (
              <span key={arg.name} className="font-mono text-[12px] text-gray-700">
                {arg.name}: {arg.type}
                {arg.required ? '' : ' (optional)'}
              </span>
            ))}
          </div>
        )}
      </Row>
      <Row label="Gives back">
        {plugin.output === null ? <span className="text-gray-400">Nothing</span> : <span className="font-mono text-[12px] text-gray-700">{plugin.output}</span>}
      </Row>
    </Card>
  );
}

export function PluginDetailView({ detail, manage }: { detail: PluginDetail; manage?: ReactNode }) {
  const skip = skipNoteOf(detail);
  return (
    <PaneBody>
      <div className="mb-[18px] flex flex-wrap items-center gap-3.5">
        <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center self-center rounded-[11px] bg-gray-100 text-gray-600 @[460px]:h-12 @[460px]:w-12">
          <Puzzle size={20} />
        </div>
        <div className="min-w-[8rem] flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[15px] font-semibold text-gray-900 @[460px]:text-[17px]">{detail.package}</span>
            {skip !== null && <Badge tone="amber">{skip.label}</Badge>}
          </div>
          {detail.description !== null && <div className="mt-0.5 text-gray-500">{detail.description}</div>}
        </div>
      </div>

      {skip !== null && (
        <Card>
          <Row label="Problem">
            <span className="text-amber-700">{skip.text}</span>
          </Row>
        </Card>
      )}

      <Card>
        <Row label="In a program">
          <CodeSnippet code={detail.importLine} />
        </Row>
        <Row label="From">{detail.origin === 'team' ? 'Added by your team' : 'Bundled with Listen-Fire'}</Row>
      </Card>

      {detail.plugins.map((plugin) => (
        <PluginEntry key={plugin.call} plugin={plugin} />
      ))}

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
          {manage !== undefined && <Row label="Manage">{manage}</Row>}
        </Card>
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
      manage={data.team !== null && listed?.mayManage === true ? <ManageModule slug={data.team.slug} backTo="/plugins" /> : undefined}
    />
  );
}
