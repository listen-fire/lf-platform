// Running a finished run again: which stored event it came from, and every reason
// it cannot be, said in words. A run does not record which event of its delivery
// started it, so only a delivery that brought one event is exact; for more it
// refuses rather than guess.

import { sql } from 'kysely';

import type { TeamId } from '../../generated/kysely/core/Team';

import { getAutomationsQb } from '../../lib/kysely';
import { Whose } from '../access/whose';
import { eventCountOf } from '../inbound/arrival_ledger';
import { listenPauses } from '../inbound/listen_pause';
import { automationRefs } from './observability';

export interface RerunRunRow {
  id: string;
  status: string;
  delivery_id: string | null;
  adapter_type: string | null;
  trigger_id: string;
  dry_run: boolean;
  steps: unknown;
  movement_version_id: string | null;
  started_at: Date;
}

export interface RerunDeps {
  loadRun(teamId: string, runId: string): Promise<RerunRunRow | null>;
  ownerOf(teamId: string, runId: string): Promise<{ automationId: string | null } | undefined>;
  automationName(triggerId: string): Promise<string>;
  eventCountOf(teamId: string, deliveryId: string): Promise<number | null>;
  pausedBecause(teamId: string, triggerId: string): Promise<string | null>;
  replayOf(teamId: string, deliveryId: string): Promise<string | null>;
}

export type RerunPlan =
  | { ok: true; automationId: string; automationName: string; deliveryId: string; triggerId: string; run: RerunRunRow }
  | { ok: false; refusal: string };

const refuse = (refusal: string): RerunPlan => ({ ok: false, refusal });

const realDeps: RerunDeps = {
  async loadRun(teamId, runId) {
    if (!/^[0-9a-f-]{36}$/i.test(runId)) return null;
    const { rows } = await sql<RerunRunRow>`
      select id::text as id, status, delivery_id::text as delivery_id, trigger_payload #>> '{adapterType}' as adapter_type,
             trigger_id, dry_run, steps, movement_version_id::text as movement_version_id, started_at
      from automations.trigger_run where id = ${runId}::uuid and team_id = ${teamId}::uuid`.execute(getAutomationsQb(['trigger_run']));
    return rows[0] ?? null;
  },
  ownerOf: (teamId, runId) => Whose.automationOfRun({ runId, teamIds: [teamId] }),
  async automationName(triggerId) {
    return (await automationRefs([triggerId])).get(triggerId)?.name ?? 'an automation';
  },
  eventCountOf: (teamId, deliveryId) => eventCountOf(teamId as TeamId, deliveryId),
  async pausedBecause(teamId, triggerId) {
    const pauses = await listenPauses({ teamId: teamId as TeamId, triggerIds: [triggerId] });
    return pauses.get(triggerId)?.reason ?? null;
  },
  async replayOf(teamId, deliveryId) {
    const { rows } = await sql<{ replay_of: string | null }>`
      select replay_of::text as replay_of from automations.delivery where id = ${deliveryId}::uuid and team_id = ${teamId}::uuid`.execute(
      getAutomationsQb(['delivery']),
    );
    return rows[0]?.replay_of ?? null;
  },
};

export async function planRerun(input: { teamId: string; runId: string }, deps: RerunDeps = realDeps): Promise<RerunPlan> {
  const run = await deps.loadRun(input.teamId, input.runId);
  const owner = run === null ? undefined : await deps.ownerOf(input.teamId, input.runId);
  if (run === null || owner === undefined || owner.automationId === null) return refuse('Run not found.');
  if (run.status === 'running' || run.status === 'parked') return refuse('This run is still going. Stop it or wait for it to finish.');
  if (run.adapter_type === 'manual') return refuse('A run started by hand has no stored event. Start it again with Run now.');
  if (run.delivery_id === null) return refuse('This run recorded no delivery, so there is no stored event to run again.');

  // The rule the arrival ledger uses: a replay's run belongs to the delivery it replayed.
  const deliveryId = (await deps.replayOf(input.teamId, run.delivery_id)) ?? run.delivery_id;
  const events = await deps.eventCountOf(input.teamId, deliveryId);
  if (events !== null && events > 1) {
    return refuse(`This run came from one of ${events} events in one delivery, and the run does not record which, so it cannot be re-run on its own.`);
  }
  const paused = await deps.pausedBecause(input.teamId, run.trigger_id);
  if (paused !== null) return refuse(`Its listener is stopped (${paused}). A re-run would be held and run nothing: resume the listener first.`);

  return {
    ok: true,
    automationId: owner.automationId,
    automationName: await deps.automationName(run.trigger_id),
    deliveryId,
    triggerId: run.trigger_id,
    run,
  };
}
