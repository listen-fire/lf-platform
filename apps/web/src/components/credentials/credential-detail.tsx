'use client';

// One credential's detail pane, as a pure view of what the server sends: the
// header with the actions it offers, then the sections in order. A locked
// credential (a team admin's, which they may not use) shows its header and who
// may use it, and nothing it holds.

import { KeyRound, PenLine, RefreshCw, Trash2 } from 'lucide-react';

import type { RouterOutputs } from '@/lib/trpc';
import { Button } from '@/components/ui';
import { MoreMenu } from '@/components/list-detail/more-menu';

import { builtInIconType, IconTile } from './credential-row';
import { AccessSection, Card, Code, CopyButton, HoldsSection, ProgramSection, Row, UsedBySection } from './detail-sections';

export type CredentialDetail = RouterOutputs['views']['credentials']['detail'];
export type CredentialAction = CredentialDetail['actions'][number];
export type BuiltInDetail = RouterOutputs['views']['credentials']['builtInDetail'];

/** The parts of the pane that read the server themselves; left out where nothing can read it (tests). */
export interface LiveSections {
  telegram?: React.ReactNode;
  sheets?: React.ReactNode;
  events?: React.ReactNode;
}

const ACTION_ICON = 'h-3.5 w-3.5';

// The header's buttons; delete sits in the ⋯ menu, and the rest are sections of their own.
function headerButton(action: CredentialAction, onAction: (a: CredentialAction) => void): React.ReactNode {
  const button = (icon: React.ReactNode, label: string) => (
    <Button key={action} type="button" size="sm" onClick={() => onAction(action)}>
      {icon}
      {label}
    </Button>
  );
  switch (action) {
    case 'reconnect':
      return button(<RefreshCw className={ACTION_ICON} />, 'Reconnect');
    case 'replace-key':
      return button(<KeyRound className={ACTION_ICON} />, 'Replace key');
    case 'edit':
      return button(<PenLine className={ACTION_ICON} />, 'Edit');
    case 'delete':
    case 'manage-sheets':
    case 'link-telegram':
      return null;
    default: {
      const unreachable: never = action;
      return unreachable;
    }
  }
}

function Header({
  icon,
  name,
  system,
  actions,
}: {
  icon: CredentialDetail['icon'];
  name: string;
  system: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-[18px] flex flex-wrap items-center gap-3.5">
      <IconTile icon={icon} size="header" />
      {/* A floor on the name's width, so the buttons wrap below it before the name truncates away. */}
      <div className="min-w-[8rem] flex-1">
        <div className="truncate font-mono text-[15px] font-semibold text-gray-900 @[460px]:text-[17px]">{name}</div>
        <div className="mt-0.5 truncate text-gray-500">{system}</div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  );
}

/** The pane lays itself out by its own width, not the screen's: beside the app's sidebar a wide screen can still leave it narrow. */
export function PaneBody({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container">
      <div className="p-3.5 text-[13px] @[460px]:px-[26px] @[460px]:py-[22px]">{children}</div>
    </div>
  );
}

export function CredentialDetailView({
  detail,
  onAction,
  onChangeUse,
  live = {},
}: {
  detail: CredentialDetail;
  onAction: (a: CredentialAction) => void;
  onChangeUse: () => void;
  live?: LiveSections;
}) {
  const actions = (
    <>
      {detail.actions.map((action) => headerButton(action, onAction))}
      {detail.actions.includes('delete') && (
        <MoreMenu
          items={[{ label: 'Delete', icon: <Trash2 className={ACTION_ICON} />, danger: true, onSelect: () => onAction('delete') }]}
        />
      )}
    </>
  );
  const setter = { kind: 'credential', facts: detail } as const;

  if (detail.locked) {
    return (
      <PaneBody>
        <Header icon={detail.icon} name={detail.name} system={detail.system} />
        <AccessSection setter={setter} users={detail.users} onChangeUse={onChangeUse} />
      </PaneBody>
    );
  }

  return (
    <PaneBody>
      <Header icon={detail.icon} name={detail.name} system={detail.system} actions={actions} />
      <HoldsSection
        detail={detail}
        extra={
          <>
            {live.telegram}
            {live.sheets}
          </>
        }
      />
      <AccessSection setter={setter} users={detail.users} onChangeUse={onChangeUse} />
      <ProgramSection lines={detail.programLines} />
      <UsedBySection usedBy={detail.usedBy} events={live.events} />
    </PaneBody>
  );
}

function addressLabel(channel: BuiltInDetail['channel']): string {
  switch (channel) {
    case 'email':
      return 'Address';
    case 'whatsapp':
      return 'Number';
    default: {
      const unreachable: never = channel;
      return unreachable;
    }
  }
}

/** A channel of the deployment itself: no credential stands behind it, the whole team may use it, and no program names it. */
export function BuiltInDetailView({ detail }: { detail: BuiltInDetail }) {
  return (
    <PaneBody>
      <Header icon={{ serviceType: builtInIconType(detail.channel) }} name={detail.channel} system={detail.system} />
      <Card>
        <Row label={addressLabel(detail.channel)} end={detail.identity !== null && <CopyButton text={detail.identity} />}>
          {detail.identity === null ? <span className="text-gray-400">None</span> : <Code>{detail.identity}</Code>}
        </Row>
      </Card>
      <AccessSection setter={{ kind: 'built-in' }} users={detail.users} />
      <UsedBySection usedBy={detail.usedBy} />
    </PaneBody>
  );
}
