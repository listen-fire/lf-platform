"use client";

// `/automations` — every saved movement script for the team, one row each.
// A script is an automation whether or not anything triggers it yet: what
// varies is what's listed under "Listens on" — a trigger, several, "On
// demand" for a manual-only script, or nothing at all for one that only
// runs when another script calls it. Clicking a row opens the saved script
// in the editor. A team admin also sees the automations they may not read,
// locked: such a row opens only who may reach it, where they can add
// themselves.

import { useState } from "react";
import Link from "next/link";
import { FileCode2, Lock, Plus } from "lucide-react";

import { trpc, type RouterOutputs } from "@/lib/trpc";
import { TAB_ORIGIN_ID } from "@/lib/tab-origin";
import { usePageTitle } from "@/components/page-title";
import { ValidityBadge } from "@/components/movements/movement-workbench";
import { LanguageVersionCell } from "@/components/movements/language-version";
import { ONLY_YOU } from "@/components/access/access-panel-view";
import { AccessPanel } from "@/components/access/access-panel";
import { Modal } from "@/components/ontology/modal";
import {
  Badge,
  ButtonLink,
  EmptyState,
  PageBody,
  PageHeader,
  PageIntro,
} from "@/components/ui";

type MovementListEntry = RouterOutputs["views"]["movement"]["list"][number];
type MovementListItem = Extract<MovementListEntry, { locked: false }>;
type LockedMovement = Extract<MovementListEntry, { locked: true }>;
type MovementListener = MovementListItem["listeners"][number];
type OtherTrigger = RouterOutputs["views"]["triggers"]["otherTriggers"][number];
function formatRelativeTime(date: string | Date) {
  const d = new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return `${Math.floor(diffHrs / 24)}d ago`;
}

function laneName(listener: MovementListener): string {
  return listener.movementName ?? listener.name;
}

function mostRecentRun(listeners: MovementListener[]): MovementListener["lastRun"] {
  return listeners.reduce<MovementListener["lastRun"]>((best, l) => {
    if (!l.lastRun) return best;
    if (!best) return l.lastRun;
    return new Date(l.lastRun.startedAt) > new Date(best.startedAt) ? l.lastRun : best;
  }, null);
}

// A paused or dry-run trigger is worth a subtle flag in the summary cell —
// the full per-trigger detail now lives on the movement's own page.
function listenerModeAnnotation(listeners: MovementListener[]): string | null {
  if (listeners.some((l) => l.runMode === "off")) return "paused";
  if (listeners.some((l) => l.runMode === "dry_run")) return "dry run";
  return null;
}

function NameCell({ movement }: { movement: MovementListItem }) {
  return (
    <td className="py-0 pr-4">
      <Link
        href={`/movements/${movement.id}`}
        className="flex items-center gap-2 py-3 pl-4 font-medium text-gray-800"
      >
        {movement.name}
        {movement.onlyYou && (
          <Badge tone="amber" testId="automation-only-you">
            {ONLY_YOU}
          </Badge>
        )}
      </Link>
    </td>
  );
}

function MovementsTable({
  columns,
  children,
}: {
  columns: string[];
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-100">
      <table className="w-full text-left text-[13px]">
        <thead>
          <tr className="border-b border-gray-100 bg-gray-50/50 text-[11px] uppercase tracking-wider text-gray-400">
            {columns.map((col, i) => (
              <th
                key={col}
                className={`py-2.5 pr-4 font-medium ${i === 0 ? "pl-4" : ""}`}
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">{children}</tbody>
      </table>
    </div>
  );
}

function StatusCell({ movement }: { movement: MovementListItem }) {
  // A trigger-less script with no problems isn't "Live" (nothing runs it
  // on its own) — but it isn't broken either, so it reads as "Ready"
  // rather than borrowing the triggered rows' badge.
  const showValidity =
    movement.listeners.length > 0 ||
    movement.validityStatus === "invalid" ||
    movement.validityStatus === "unverified";
  return (
    <td className="py-3 pr-4">
      {showValidity ? (
        <ValidityBadge validityStatus={movement.validityStatus} />
      ) : (
        <Badge tone="gray">Ready</Badge>
      )}
    </td>
  );
}

function ListensOnCell({ movement }: { movement: MovementListItem }) {
  const { listeners } = movement;
  if (listeners.length === 0) {
    return (
      <td className="py-3 pr-4 text-gray-500">
        {movement.facets.runnableOnDemand ? "On demand" : "—"}
      </td>
    );
  }
  const names = listeners.map(laneName);
  const label =
    listeners.length === 1 ? names[0] : `${names[0]} +${listeners.length - 1} more`;
  const annotation = listenerModeAnnotation(listeners);
  return (
    <td
      className="py-3 pr-4 text-gray-500"
      title={listeners.length > 1 ? names.join(", ") : undefined}
    >
      {label}
      {annotation && <span className="ml-1.5 text-gray-400">· {annotation}</span>}
    </td>
  );
}

/** An automation the viewer may not read, which as a team admin they see by name: it opens only its access. */
function LockedRow({ movement, onOpen }: { movement: LockedMovement; onOpen: (movement: LockedMovement) => void }) {
  return (
    <tr className="transition-colors hover:bg-gray-50" data-testid="automation-locked">
      <td className="py-0 pr-4" colSpan={5}>
        <button
          type="button"
          onClick={() => onOpen(movement)}
          title="You may not read this automation. As a team admin you can see and change who may."
          className="flex cursor-pointer items-center gap-2 py-3 pl-4 text-left font-medium text-gray-500"
        >
          {movement.name}
          <Badge tone="gray">
            <Lock size={10} />
            Locked
          </Badge>
        </button>
      </td>
    </tr>
  );
}

function AutomationsTable({
  movements,
  onOpenLocked,
}: {
  movements: MovementListEntry[];
  onOpenLocked: (movement: LockedMovement) => void;
}) {
  return (
    <MovementsTable columns={["Name", "Status", "Listens on", "Version", "Last run"]}>
      {movements.map((m) => {
        if (m.locked) return <LockedRow key={m.id} movement={m} onOpen={onOpenLocked} />;
        const latest = mostRecentRun(m.listeners);
        return (
          <tr key={m.id} className="transition-colors hover:bg-gray-50">
            <NameCell movement={m} />
            <StatusCell movement={m} />
            <ListensOnCell movement={m} />
            <LanguageVersionCell
              languageVersion={m.languageVersion}
              upgradeDiagnostics={m.upgradeDiagnostics}
            />
            <td className="py-3 pr-4 text-gray-400">
              {latest ? formatRelativeTime(latest.startedAt) : "—"}
            </td>
          </tr>
        );
      })}
    </MovementsTable>
  );
}

// Listens of kinds no credential or built-in channel covers: the Credentials
// page has no place for them, so they are shown here.
function OtherTriggers({ triggers }: { triggers: OtherTrigger[] }) {
  return (
    <section>
      <h2 className="mb-3 text-[13px] font-semibold text-gray-800">Other triggers</h2>
      <MovementsTable columns={["Name", "Kind", "Config"]}>
        {triggers.map((t) => (
          <tr key={t.id} data-testid="other-trigger">
            <td className="py-3 pl-4 pr-4 font-medium text-gray-800">{t.name}</td>
            <td className="py-3 pr-4 text-gray-500">{t.kindLabel}</td>
            <td className="py-3 pr-4 text-gray-500">{t.configSummary}</td>
          </tr>
        ))}
      </MovementsTable>
    </section>
  );
}

export default function AutomationsPage() {
  usePageTitle("Automations — Listen-Fire");

  const { data: movements, isLoading } = trpc.views.movement.list.useQuery();
  const { data: otherTriggers } = trpc.views.triggers.otherTriggers.useQuery();
  const [accessTarget, setAccessTarget] = useState<LockedMovement | null>(null);

  // A movement was saved or deleted elsewhere (another tab, or an agent over
  // MCP) — refresh the list so the
  // new/changed/removed automation appears without a manual reload.
  const utils = trpc.useUtils();
  trpc.views.knowledge.ontology.onResourceChange.useSubscription(
    { kinds: ["movement"] },
    {
      onData: (evt) => {
        if (evt.originId === TAB_ORIGIN_ID) return; // our own edit — already shown
        void utils.views.movement.list.invalidate();
      },
    },
  );

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Automations"
        actions={
          <ButtonLink href="/movements/new" variant="primary">
            <Plus size={13} />
            New automation
          </ButtonLink>
        }
      />
      <PageBody>
        <PageIntro>
          Scripts that move data when something happens — they listen on a
          channel, react to events, and write the results wherever they belong.
        </PageIntro>

        <div className="space-y-10">
          {isLoading ? (
            <div className="text-[13px] text-gray-400">Loading…</div>
          ) : !movements || movements.length === 0 ? (
            <EmptyState
              icon={<FileCode2 size={22} />}
              title="No automations yet."
              caption="Write a script that reacts to new items from a source and writes the results wherever they belong."
              action={
                <ButtonLink href="/movements/new" variant="secondary">
                  Write your first automation
                </ButtonLink>
              }
            />
          ) : (
            <AutomationsTable movements={movements} onOpenLocked={setAccessTarget} />
          )}
          {otherTriggers !== undefined && otherTriggers.length > 0 && (
            <OtherTriggers triggers={otherTriggers} />
          )}
        </div>
      </PageBody>
      <Modal
        isOpen={accessTarget !== null}
        onClose={() => setAccessTarget(null)}
        title={accessTarget === null ? "Access" : `Who may reach ${accessTarget.name}`}
      >
        <div className="p-5">
          {accessTarget !== null && <AccessPanel thing="automation" id={accessTarget.id} />}
        </div>
      </Modal>
    </div>
  );
}
