// Rows the run history reads, written straight into the schema (real DB).

import { randomUUID } from 'node:crypto';

import { LANGUAGE_VERSION } from 'movement-lang';

import type { TeamId } from '../../../generated/kysely/core/Team';
import type { MovementId } from '../../../generated/kysely/automations/Movement';
import type { TriggerId } from '../../../generated/kysely/automations/Trigger';
import type { TriggerRunId } from '../../../generated/kysely/automations/TriggerRun';

import { getAutomationsQb, getCoreQb } from '../../../lib/kysely';

export async function makeTeam(): Promise<TeamId> {
  const teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    .values({ id: teamId, name: `runs-${teamId.slice(0, 8)}` })
    .execute();
  return teamId;
}

export async function makeMovement(teamId: TeamId, name: string): Promise<MovementId> {
  const id = randomUUID() as MovementId;
  await getAutomationsQb(['movement'])
    .insertInto('movement')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id, team_id: teamId, name, source: 'x', language_version: LANGUAGE_VERSION } as any)
    .execute();
  return id;
}

export async function makeListen(teamId: TeamId, movementId: MovementId | null, kind = 'manual'): Promise<TriggerId> {
  const id = randomUUID() as TriggerId;
  await getAutomationsQb(['trigger'])
    .insertInto('trigger')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id, team_id: teamId, name: 'listen', kind, movement_id: movementId } as any)
    .execute();
  return id;
}

export interface RunFixture {
  triggerId: string;
  status?: string;
  startedAt?: Date;
  completedAt?: Date | null;
  failedAt?: Date | null;
  failureReason?: string | null;
  deliveryId?: string | null;
  payload?: Record<string, unknown>;
  steps?: unknown[];
  dryRun?: boolean;
  host?: 'platform' | 'lf';
}

export async function makeRun(teamId: TeamId, run: RunFixture): Promise<string> {
  const id = randomUUID() as TriggerRunId;
  await getAutomationsQb(['trigger_run'])
    .insertInto('trigger_run')
    .values({
      id,
      team_id: teamId,
      trigger_id: run.triggerId,
      trigger_type: 'webhook',
      status: run.status ?? 'success',
      started_at: run.startedAt ?? new Date(),
      completed_at: run.completedAt ?? null,
      failed_at: run.failedAt ?? null,
      failure_reason: run.failureReason ?? null,
      delivery_id: run.deliveryId ?? null,
      trigger_payload: run.payload === undefined ? null : JSON.stringify(run.payload),
      steps: JSON.stringify(run.steps ?? []),
      dry_run: run.dryRun ?? false,
      host: run.host ?? 'platform',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any)
    .execute();
  return id;
}

/** A step that applied these plans: `{ adapter, type, committed }` each. */
export function stepOf(plans: { adapterType: string; recordType: string; committed?: boolean; created?: boolean }[], trace: string[] = []) {
  return {
    tgId: 'tg',
    status: 'success',
    appliedActionPlans: plans.map((p) => ({ created: true, committed: true, ...p })),
    diagnostics: { trace },
    errors: [],
  };
}
