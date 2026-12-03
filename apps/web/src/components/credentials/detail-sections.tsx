'use client';

// The sections of a credential's detail pane, top to bottom after its header:
// what it holds (by how it connects), who set it and who may use it, the line
// a program writes, and what uses it. Labels and values only.

import { useState } from 'react';
import Link from 'next/link';
import { Check, Copy, FileText, Layers, Lock, PenLine, Sparkles, User, Users as UsersIcon, Workflow } from 'lucide-react';

import { Button } from '@/components/ui';

import { setByName, type CredentialRowFacts, type Users } from './list-filter';
import type { CredentialDetail } from './credential-detail';

const SMALL_ICON = 'h-3.5 w-3.5 shrink-0';

export function Card({ children }: { children: React.ReactNode }) {
  return <div className="mb-3.5 rounded-[10px] border border-gray-100">{children}</div>;
}

/** `align: 'top'` keeps the label at the top of a row whose content runs long, rather than centred beside it. */
export function Row({
  label,
  end,
  align = 'center',
  children,
}: {
  label: React.ReactNode;
  end?: React.ReactNode;
  align?: 'center' | 'top';
  children?: React.ReactNode;
}) {
  return (
    <div
      className={`flex min-h-10 flex-wrap ${align === 'top' ? 'items-start' : 'items-center'} gap-x-3 gap-y-[3px] border-t border-gray-50 px-3.5 py-[9px] first:border-t-0 @[460px]:flex-nowrap`}
    >
      <div className="flex w-full shrink-0 items-center gap-1.5 text-[11.5px] text-gray-500 @[460px]:w-[130px] @[460px]:text-[13px]">
        {label}
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {children}
        {end !== undefined && <span className="ml-auto">{end}</span>}
      </div>
    </div>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      aria-label="Copy"
      title="Copy"
      className="!px-1.5"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          // Clipboard unavailable (permissions, non-secure context): the text is on screen to copy by hand.
        }
      }}
    >
      {copied ? <Check className={`${SMALL_ICON} text-emerald-500`} /> : <Copy className={SMALL_ICON} />}
    </Button>
  );
}

export function Code({ children }: { children: React.ReactNode }) {
  return (
    <span className="min-w-0 break-all rounded-md border border-gray-100 bg-gray-50 px-2 py-0.5 font-mono text-[12px] text-gray-700">
      {children}
    </span>
  );
}

export function Dot({ tone }: { tone: 'green' | 'amber' }) {
  return <span className={`inline-block h-[7px] w-[7px] rounded-full ${tone === 'green' ? 'bg-green-600' : 'bg-amber-500'}`} />;
}

const SECRET = '••••••••••••';

// Putting a sign-in back is a reconnect; anything else is a key replaced or an edit, so its state is named, not its remedy.
function unreadableLabel(how: CredentialDetail['how']): string {
  switch (how) {
    case 'sign-in':
      return 'Needs reconnecting';
    case 'key':
    case 'made-by-listen-fire':
    case 'shared-bot':
    case 'built-in':
      return "Can't be read";
    default: {
      const unreachable: never = how;
      return unreachable;
    }
  }
}

function statusRow({ status, how }: Pick<CredentialDetail, 'status' | 'how'>): React.ReactNode {
  switch (status) {
    case null:
      return null;
    case 'signed-in':
      return (
        <Row key="status" label="Status">
          <Dot tone="green" /> Signed in
        </Row>
      );
    case 'needs-reconnect':
      return (
        <Row key="status" label="Status">
          <Dot tone="amber" /> {unreadableLabel(how)}
        </Row>
      );
    default: {
      const unreachable: never = status;
      return unreachable;
    }
  }
}

function sentenceCase(words: string[]): string {
  const joined = words.join(', ');
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

function fieldRows(fields: CredentialDetail['fields']): React.ReactNode[] {
  return fields.map((field) =>
    field.secret ? (
      <Row key={field.name} label={field.label}>
        <span className="tracking-[2px] text-gray-400">{SECRET}</span>
      </Row>
    ) : (
      <Row key={field.name} label={field.label}>
        <span className="min-w-0 break-all text-gray-900">{field.value ?? '—'}</span>
      </Row>
    ),
  );
}

// The rows only the connecting kind decides; every kind then lists its fields.
function kindRows(detail: CredentialDetail): React.ReactNode[] {
  switch (detail.how) {
    case 'sign-in':
      return [
        detail.identity !== null && (
          <Row key="account" label="Account">
            <span className="min-w-0 truncate">{detail.identity}</span>
          </Row>
        ),
        detail.permissions !== null && detail.permissions.length > 0 && (
          <Row key="permissions" label="Permissions">
            {sentenceCase(detail.permissions)}
          </Row>
        ),
      ];
    case 'made-by-listen-fire':
      return [
        <Row key="made" label="Key">
          <Sparkles className={SMALL_ICON} /> Made by Listen-Fire
        </Row>,
      ];
    case 'key':
    case 'shared-bot':
    case 'built-in':
      return [];
    default: {
      const unreachable: never = detail.how;
      return unreachable;
    }
  }
}

/** What the credential holds, by how it connects; `extra` carries the sections that read the server themselves. */
export function HoldsSection({ detail, extra }: { detail: CredentialDetail; extra?: React.ReactNode }) {
  const rows = [statusRow(detail), ...kindRows(detail), ...fieldRows(detail.fields)].filter(Boolean);
  return (
    <>
      {rows.length > 0 && <Card>{rows}</Card>}
      {extra}
    </>
  );
}

// "3 Nov 2026". UTC so the date does not depend on the viewer's zone.
function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function MayUse({ users }: { users: Users }) {
  switch (users.kind) {
    case 'team':
      return (
        <>
          <UsersIcon className={SMALL_ICON} /> Everyone on the team
        </>
      );
    case 'only-you':
      return (
        <>
          <User className={SMALL_ICON} /> Only you
        </>
      );
    case 'people':
      return (
        <>
          <UsersIcon className={SMALL_ICON} /> {users.names.join(', ')}
        </>
      );
    case 'not-you':
      return (
        <>
          <Lock className={SMALL_ICON} /> Not you
        </>
      );
    default: {
      const unreachable: never = users;
      return unreachable;
    }
  }
}

export type Setter = { kind: 'credential'; facts: CredentialRowFacts } | { kind: 'built-in' };

function SetBy({ setter }: { setter: Setter }) {
  switch (setter.kind) {
    case 'credential':
      return (
        <>
          <PenLine className={SMALL_ICON} /> {setByName(setter.facts)} · {longDate(setter.facts.setAt)}
        </>
      );
    case 'built-in':
      return (
        <>
          <Layers className={SMALL_ICON} /> Built in
        </>
      );
    default: {
      const unreachable: never = setter;
      return unreachable;
    }
  }
}

/** Who set it and who may use it; `onChangeUse` absent where the use list cannot change. */
export function AccessSection({ setter, users, onChangeUse }: { setter: Setter; users: Users; onChangeUse?: () => void }) {
  return (
    <Card>
      <Row label="Set by">
        <SetBy setter={setter} />
      </Row>
      <Row
        label="May use it"
        end={
          onChangeUse && (
            <Button type="button" size="sm" onClick={onChangeUse}>
              Change
            </Button>
          )
        }
      >
        <MayUse users={users} />
      </Row>
    </Card>
  );
}

export function ProgramSection({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <Card>
      {lines.map((line, index) => (
        <Row key={line} label={index === 0 ? 'Program' : ''} end={<CopyButton text={line} />}>
          <Code>{line}</Code>
        </Row>
      ))}
    </Card>
  );
}

const CHIP =
  'inline-flex min-w-0 max-w-full items-center gap-[5px] rounded-md border border-gray-100 bg-white px-2 py-[3px] text-[12px] text-gray-700 hover:border-gray-300';

/** What uses it; `events` is the recent-events row, which reads the server itself. */
export function UsedBySection({ usedBy, events }: { usedBy: CredentialDetail['usedBy']; events?: React.ReactNode }) {
  const none = usedBy.automations.length === 0 && usedBy.movements.length === 0;
  return (
    <Card>
      <Row label="Used by">
        {none && <span className="text-gray-400">None</span>}
        {usedBy.automations.map((automation) => (
          <Link key={automation.id} href={`/automations/${automation.id}`} className={CHIP}>
            <Workflow className={SMALL_ICON} />
            <span className="truncate">{automation.name}</span>
          </Link>
        ))}
        {usedBy.movements.map((movement) => (
          <Link key={movement.id} href={`/movements/${movement.id}`} className={CHIP}>
            <FileText className={SMALL_ICON} />
            <span className="truncate">{movement.name}</span>
          </Link>
        ))}
      </Row>
      {events}
    </Card>
  );
}

export function SkeletonPane() {
  return (
    <div className="px-[26px] py-[22px]">
      <div className="mb-[18px] flex items-center gap-3.5">
        <div className="h-12 w-12 animate-pulse rounded-[11px] bg-gray-100" />
        <div className="flex-1 space-y-1.5">
          <div className="h-4 w-40 animate-pulse rounded bg-gray-100" />
          <div className="h-3 w-24 animate-pulse rounded bg-gray-50" />
        </div>
      </div>
      <div className="h-24 animate-pulse rounded-[10px] bg-gray-50" />
    </div>
  );
}
