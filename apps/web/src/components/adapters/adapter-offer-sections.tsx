'use client';

// The live half of an adapter's page: what it can start an automation with,
// the records it can read and write, an MCP server's tools. Each state of the
// read has its own quiet line, so a slow or failing system never hides the
// fixed parts of the page.
//
// Every item is one closed row (its name, then one grey sentence), because
// module descriptions are written for agents and run long. Opening a row shows
// its fields by name and type; the long text is one click further, in a
// single panel under the grid.

import { useId, useState, type ReactNode } from 'react';
import { Bell, ChevronRight, Database, Wrench, type LucideIcon } from 'lucide-react';

import { Button } from '@/components/ui';

import { accessLine, firstSentence, saysMore, type AdapterDescription, type AdapterDetail, type DescriptionState } from './adapter-items';
import { QuietLine, Section, SectionIcon, SectionTitle } from './adapter-section';

type Offered<K extends AdapterDescription['state']> = Extract<AdapterDescription, { state: K }>;
type Field = NonNullable<Offered<'catalog'>['events'][number]['fields']>[number];

/** What the panel under a row's grid shows: one field's description, or the item's own. */
type Shown = { kind: 'field'; name: string } | { kind: 'item' } | null;

const NAME = 'mr-3 text-[15px] font-semibold text-gray-900 @[460px]:text-[16px]';
const SUMMARY = 'min-w-0 max-w-full flex-1 basis-40 truncate text-[14px] text-gray-500 @[460px]:text-[15px]';
const LONG_TEXT = 'm-0 max-w-[520px] whitespace-pre-line text-[14px] leading-normal text-gray-700';

function sameShown(a: Shown, b: NonNullable<Shown>): boolean {
  if (a === null || a.kind !== b.kind) return false;
  return a.kind === 'item' || (b.kind === 'field' && a.name === b.name);
}

/** In the grid a long type is cut to its cell (full text in `title`); in the panel it wraps whole. */
function FieldName({ field, clip = false }: { field: Field; clip?: boolean }) {
  return (
    <>
      {/* In the grid the name keeps its width and the type gives way; a name wider than its cell still wraps. */}
      <span className={`${clip ? 'shrink-0' : 'min-w-0'} max-w-full font-mono text-[13px] text-gray-900 [overflow-wrap:anywhere]`}>{field.name}</span>
      {clip ? (
        <span title={field.type} className="min-w-0 truncate font-mono text-[12px] text-gray-500">
          {field.type}
        </span>
      ) : (
        <span className="min-w-0 font-mono text-[12px] text-gray-500 [overflow-wrap:anywhere]">{field.type}</span>
      )}
    </>
  );
}

function PanelBody({ shown, fields, about }: { shown: NonNullable<Shown>; fields: Field[]; about: string | null }) {
  switch (shown.kind) {
    case 'item':
      return <p className="m-0 whitespace-pre-line">{about}</p>;
    case 'field': {
      const field = fields.find((f) => f.name === shown.name);
      if (field === undefined) return null;
      return (
        <>
          <div className="mb-1 flex flex-wrap items-baseline gap-x-1.5">
            <FieldName field={field} />
          </div>
          <p className="m-0 whitespace-pre-line">{field.description}</p>
        </>
      );
    }
    default: {
      const unreachable: never = shown;
      return unreachable;
    }
  }
}

/** Names and types only; a field with a description opens it in the panel below. */
function FieldGrid({ fields, about }: { fields: Field[]; about: string | null }) {
  const [shown, setShown] = useState<Shown>(null);
  const panelId = useId();
  const toggle = (next: NonNullable<Shown>) => setShown((was) => (sameShown(was, next) ? null : next));
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(170px,1fr))] gap-x-4 gap-y-2">
        {fields.map((field) =>
          field.description === null ? (
            <span key={field.name} className="flex min-w-0 items-baseline gap-x-1.5">
              <FieldName field={field} clip />
            </span>
          ) : (
            <button
              key={field.name}
              type="button"
              aria-expanded={sameShown(shown, { kind: 'field', name: field.name })}
              aria-controls={panelId}
              onClick={() => toggle({ kind: 'field', name: field.name })}
              className="flex min-w-0 cursor-pointer items-baseline gap-x-1.5 rounded text-left hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
            >
              <FieldName field={field} clip />
            </button>
          ),
        )}
      </div>
      {about !== null && (
        <button
          type="button"
          aria-expanded={sameShown(shown, { kind: 'item' })}
          aria-controls={panelId}
          onClick={() => toggle({ kind: 'item' })}
          className="mt-2 cursor-pointer text-[13px] font-medium text-primary-700 hover:underline"
        >
          Details
        </button>
      )}
      {/* Always mounted, so a screen reader announces each text it is given. */}
      <div id={panelId} aria-live="polite">
        {shown !== null && (
          <div className="mt-3 max-w-[520px] rounded-lg bg-gray-50 px-3 py-2.5 text-[14px] leading-normal text-gray-700">
            <PanelBody shown={shown} fields={fields} about={about} />
          </div>
        )}
      </div>
    </>
  );
}

/**
 * One event, record or tool. `about` is the item's full description when it
 * says more than `summary`; a row with neither fields nor more to say has
 * nothing to open.
 */
export function OfferRow({
  name,
  summary,
  about,
  fields = null,
}: {
  name: string;
  summary: string | null;
  about: string | null;
  fields?: Field[] | null;
}) {
  const title = (
    <span className="flex min-w-0 flex-1 flex-wrap items-baseline">
      <span className={`${NAME} [overflow-wrap:anywhere]`}>{name}</span>
      {summary !== null && (
        <span title={summary} className={SUMMARY}>
          {summary}
        </span>
      )}
    </span>
  );
  const hasFields = fields !== null && fields.length > 0;
  if (!hasFields && about === null) {
    return (
      <div className="flex items-baseline gap-3 border-t border-gray-100 py-3.5">
        <span className="w-[11px] shrink-0" />
        {title}
      </div>
    );
  }
  return (
    <details className="group border-t border-gray-100">
      <summary className="flex cursor-pointer list-none items-baseline gap-3 py-3.5 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="h-[11px] w-[11px] shrink-0 self-center text-gray-500 transition-transform group-open:rotate-90" strokeWidth={3} aria-hidden />
        {title}
      </summary>
      <div className="pb-[18px] pl-[23px]">
        {hasFields ? <FieldGrid fields={fields} about={about} /> : <p className={LONG_TEXT}>{about}</p>}
      </div>
    </details>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <div className="border-b border-gray-100">{children}</div>;
}

function summaryOf(description: string | null): string | null {
  return description === null ? null : firstSentence(description);
}

function Catalog({ offered }: { offered: Offered<'catalog'> }) {
  return (
    <>
      {offered.events.length > 0 && (
        <Section icon={Bell} title="Listen for">
          <Rows>
            {offered.events.map((event) => (
              <OfferRow
                key={event.name}
                name={event.name}
                summary={summaryOf(event.description)}
                about={saysMore(event.description) ? event.description : null}
                fields={event.fields}
              />
            ))}
          </Rows>
        </Section>
      )}
      {offered.records.length > 0 && (
        <Section icon={Database} title="Read and write">
          <Rows>
            {offered.records.map((record) => (
              <OfferRow
                key={record.name}
                name={record.name}
                summary={accessLine(record)}
                about={record.description}
                fields={record.fields}
              />
            ))}
          </Rows>
        </Section>
      )}
    </>
  );
}

function Tools({ offered }: { offered: Offered<'tools'> }) {
  return (
    <Section icon={Wrench} title="Tools it offers">
      {offered.tools.length === 0 ? (
        <QuietLine>None</QuietLine>
      ) : (
        <Rows>
          {offered.tools.map((tool) => (
            <OfferRow key={tool.name} name={tool.name} summary={summaryOf(tool.description)} about={saysMore(tool.description) ? tool.description : null} />
          ))}
        </Rows>
      )}
    </Section>
  );
}

function noCredentialCopy(detail: Pick<AdapterDetail, 'name' | 'kind'>): { icons: LucideIcon[]; title: string; text: string } {
  switch (detail.kind) {
    case 'built-in':
    case 'server':
      return { icons: [Bell, Database], title: 'What you can listen for, read and write', text: `${detail.name} describes these once it has a credential.` };
    case 'mcp':
      return { icons: [Wrench], title: 'The tools it offers', text: `${detail.name} lists its tools once it has a credential.` };
    default: {
      const unreachable: never = detail.kind;
      return unreachable;
    }
  }
}

/** In place of the live sections while the adapter has no credential to read through. */
function NoCredentialPanel({ detail, onAddCredential }: { detail: Pick<AdapterDetail, 'name' | 'kind'>; onAddCredential?: () => void }) {
  const { icons, title, text } = noCredentialCopy(detail);
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-dashed border-gray-200 p-4 @[460px]:p-6">
      <div className="flex items-center gap-2.5">
        {icons.map((icon, i) => (
          <SectionIcon key={i} icon={icon} />
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <SectionTitle>{title}</SectionTitle>
        <p className="m-0 text-[14px] leading-normal text-gray-500 @[460px]:text-[15px]">
          {text}
          {onAddCredential !== undefined && ' Add a credential to see them here.'}
        </p>
      </div>
      {onAddCredential !== undefined && (
        <Button type="button" variant="primary" onClick={onAddCredential} className="self-start">
          Add credential
        </Button>
      )}
    </section>
  );
}

function FailedLine({ detail }: { detail: Pick<AdapterDetail, 'name' | 'kind'> }) {
  return <QuietLine>{detail.kind === 'mcp' ? "Couldn't reach this server just now." : `Couldn't read what ${detail.name} offers just now.`}</QuietLine>;
}

/**
 * The sections the description fills, or the one line that says why it has
 * none. `onAddCredential` is absent when the reader can't add one.
 */
export function OfferSections({
  detail,
  description,
  onAddCredential,
}: {
  detail: Pick<AdapterDetail, 'name' | 'kind'>;
  description: NonNullable<DescriptionState>;
  onAddCredential?: () => void;
}) {
  if (description.status === 'loading') return <QuietLine>Reading what {detail.name} offers…</QuietLine>;
  if (description.status === 'error') return <FailedLine detail={detail} />;
  const { value } = description;
  switch (value.state) {
    case 'needs-credential':
      return <NoCredentialPanel detail={detail} onAddCredential={onAddCredential} />;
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
