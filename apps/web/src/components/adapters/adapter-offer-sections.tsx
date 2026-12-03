'use client';

// The live half of an adapter's pane: what it can start an automation with,
// the records it can read and write, an MCP server's tools. Each state of the
// read has its own line, so a slow or failing system never hides the fixed
// detail beside it.

import type { ReactNode } from 'react';

import { Card, Row } from '@/components/credentials/detail-sections';

import type { AdapterDescription, AdapterDetail, DescriptionState } from './adapter-items';

type Offered<K extends AdapterDescription['state']> = Extract<AdapterDescription, { state: K }>;
type Field = NonNullable<Offered<'catalog'>['events'][number]['fields']>[number];

const ACCESS = [
  ['read', 'Read'],
  ['create', 'Create'],
  ['update', 'Update'],
  ['delete', 'Delete'],
] as const;

function StatusLine({ children }: { children: ReactNode }) {
  return <div className="mb-3.5 px-0.5 text-[13px] text-gray-500">{children}</div>;
}

function Fields({ fields }: { fields: Field[] }) {
  return (
    <ul className="mt-1 space-y-0.5">
      {fields.map((field) => (
        <li key={field.name} className="min-w-0 text-[12px] text-gray-500">
          <span className="font-mono text-gray-700">{field.name}</span> <span className="font-mono text-gray-400">{field.type}</span>
          {field.description !== null && <span> · {field.description}</span>}
        </li>
      ))}
    </ul>
  );
}

function Block({ name, description, children }: { name: string; description: string | null; children?: ReactNode }) {
  return (
    <div className="w-full min-w-0 py-0.5">
      <div className="break-words text-[13px] font-medium text-gray-900">{name}</div>
      {description !== null && <div className="text-[12px] text-gray-500">{description}</div>}
      {children}
    </div>
  );
}

function Catalog({ offered }: { offered: Offered<'catalog'> }) {
  return (
    <>
      {offered.events.length > 0 && (
        <Card>
          <Row label="Listen for" align="top">
            {offered.events.map((event) => (
              <Block key={event.name} name={event.name} description={event.description}>
                {event.fields !== null && event.fields.length > 0 && <Fields fields={event.fields} />}
              </Block>
            ))}
          </Row>
        </Card>
      )}
      {offered.records.length > 0 && (
        <Card>
          <Row label="Read and write" align="top">
            {offered.records.map((record) => (
              <Block key={record.name} name={record.name} description={record.description}>
                <div className="mt-1 flex flex-wrap gap-1">
                  {ACCESS.filter(([key]) => record[key]).map(([, label]) => (
                    <span key={label} className="rounded-md bg-gray-50 px-1.5 py-0.5 text-[11px] text-gray-600">
                      {label}
                    </span>
                  ))}
                </div>
                {record.fields !== null && record.fields.length > 0 && <Fields fields={record.fields} />}
                {record.moreFields > 0 && <div className="mt-0.5 text-[12px] text-gray-400">+{record.moreFields} more fields</div>}
              </Block>
            ))}
          </Row>
        </Card>
      )}
    </>
  );
}

function Tools({ offered }: { offered: Offered<'tools'> }) {
  return (
    <Card>
      <Row label="Tools it offers" align="top">
        {offered.tools.length === 0 ? (
          <span className="text-[13px] text-gray-500">None</span>
        ) : (
          offered.tools.map((tool) => <Block key={tool.name} name={tool.name} description={tool.description} />)
        )}
      </Row>
    </Card>
  );
}

/** The sections the description fills, or the one line that says why it has none. */
export function OfferSections({ detail, description }: { detail: Pick<AdapterDetail, 'name' | 'kind'>; description: NonNullable<DescriptionState> }) {
  if (description.status === 'loading') return <StatusLine>Reading what {detail.name} offers…</StatusLine>;
  if (description.status === 'error') return <FailedLine detail={detail} />;
  const { value } = description;
  switch (value.state) {
    case 'needs-credential':
      return <StatusLine>Add a credential to see what {detail.name} offers.</StatusLine>;
    case 'failed':
      return <FailedLine detail={detail} />;
    case 'catalog':
      return <Catalog offered={value} />;
    case 'tools':
      return <Tools offered={value} />;
    default: {
      const unreachable: never = value;
      return unreachable;
    }
  }
}

function FailedLine({ detail }: { detail: Pick<AdapterDetail, 'name' | 'kind'> }) {
  return <StatusLine>{detail.kind === 'mcp' ? "Couldn't reach this server just now." : `Couldn't read what ${detail.name} offers just now.`}</StatusLine>;
}
