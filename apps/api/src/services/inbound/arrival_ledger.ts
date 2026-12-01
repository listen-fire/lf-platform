// A movement's arrival ledger: what reached its listens, as the activity list
// and the automations connector show it (ruling 4). It names each delivery
// and listen a replay takes, never the request a delivery kept (ruling 3).

import { sql } from 'kysely';
import { arrivalReceiptKey } from 'movement-engine/public/inbound';

import type { TeamId } from '../../generated/kysely/core/Team';

import { getAutomationsQb } from '../../lib/kysely';
import { readKeptRequest } from './captured_request';

/** How an arrival reached one of a movement's listens: a run it started, an
 *  `Arrival Not Judged` fact (the listen could not tell), one the listen
 *  waits on (its host function could not be reached, or an earlier arrival
 *  waits), which its retry judges again, or a carried version's receipt that
 *  ran nothing (`does_not_fire`: its gate dropped it, or it failed before its
 *  run started), with the reason, as "why didn't this fire?" says one. */
export type MovementEventStatus = 'ran' | 'run_failed' | 'not_judged' | 'waiting_for_host' | 'does_not_fire';

export type MovementEventItem = {
  id: string;
  /** The lane (trigger name) of the listen it reached. */
  lane: string;
  /** The listen, and the kept delivery it came in: what a replay names. */
  triggerId: string;
  deliveryId: string | null;
  /** Which of the delivery's events it was, when that is known: what "Run with this event" names. */
  arrivalIndex: number | null;
  /** The module it came from. */
  adapterType: string;
  status: MovementEventStatus;
  failureReason: string | null;
  /** For a fact, which attempt (0 as delivered, one more per replay). */
  attempt: number | null;
  occurredAt: Date;
  createdAt: Date;
};

/** The receipt keys of the events each delivery brought, in order; a delivery that kept no request is left out. */
async function eventKeysOf(teamId: TeamId, deliveryIds: readonly string[]): Promise<Map<string, readonly string[]>> {
  if (deliveryIds.length === 0) return new Map();
  const { rows } = await sql<{ id: string; request: unknown }>`
    select id::text as id, request from automations.delivery
    where team_id = ${teamId}::uuid and id::text in (${sql.join(deliveryIds)}) and request is not null`.execute(getAutomationsQb(['delivery']));
  const keys = new Map<string, readonly string[]>();
  for (const row of rows) {
    const kept = readKeptRequest(row.request);
    if (kept === null) continue;
    keys.set(
      row.id,
      'page' in kept
        ? kept.page.arrivals.flatMap((arrival) => ('gone' in arrival ? [] : [arrivalReceiptKey(arrival)]))
        : (kept.request.arrivalIds ?? []),
    );
  }
  return keys;
}

/** How many events a delivery brought; null when it kept no request. */
export async function eventCountOf(teamId: TeamId, deliveryId: string): Promise<number | null> {
  return (await eventKeysOf(teamId, [deliveryId])).get(deliveryId)?.length ?? null;
}

/**
 * The arrival ledger for a movement's listens, newest first: each run an
 * arrival started (with the delivery it came in), each arrival a listen
 * could not judge (ruling 4: each with its replay), and each receipt of a
 * carried version that started no run, with why. A listen edited since keeps
 * its facts under the pipeline it had, so they are not shown here.
 */
export async function movementEventsImpl(params: { teamId: TeamId; movementId: string }): Promise<MovementEventItem[]> {
  const { teamId, movementId } = params;
  const exec = getAutomationsQb(['trigger', 'trigger_run', 'arrival_unjudged', 'delivery', 'trigger_event']);
  const { rows: runs } = await sql<{
    id: string;
    trigger_id: string;
    lane: string;
    kind: string;
    delivery_id: string;
    status: string;
    failure_reason: string | null;
    created_at: Date;
  }>`
    select r.id::text as id, t.id::text as trigger_id, t.name as lane, t.kind,
           coalesce(d.replay_of, r.delivery_id)::text as delivery_id, r.status, r.failure_reason, r.created_at
    from automations.trigger t
    join automations.trigger_run r on r.trigger_id = t.id::text and r.team_id = t.team_id
    -- A run a replay started names the replay's delivery; a replay is of the delivery replayed.
    left join automations.delivery d on d.id = r.delivery_id and d.team_id = r.team_id
    where t.team_id = ${teamId}::uuid and t.movement_id = ${movementId}::uuid and r.delivery_id is not null
    order by r.created_at desc limit 50`.execute(exec);
  const { rows: facts } = await sql<{
    trigger_id: string;
    lane: string;
    kind: string;
    pipeline: string;
    arrival: string;
    attempt: number;
    delivery_id: string | null;
    reason: string;
    noted_at: Date;
    waiting: boolean;
  }>`
    select t.id::text as trigger_id, t.name as lane, t.kind, u.pipeline, u.arrival, u.attempt, u.delivery_id, u.reason, u.noted_at, u.waiting
    from automations.trigger t
    join automations.arrival_unjudged u on u.team_id = t.team_id and u.pipeline = t.config->'listen'->>'pipeline'
    where t.team_id = ${teamId}::uuid and t.movement_id = ${movementId}::uuid
    order by u.noted_at desc limit 50`.execute(exec);
  // A carried version's receipts that started no run: its gate dropped it, or it
  // failed before a run started, at the time that was decided (a receipt's own
  // created_at has no time zone). One that started a run is listed by its run.
  const { rows: receipts } = await sql<{
    id: string;
    trigger_id: string;
    lane: string;
    kind: string;
    delivery_id: string | null;
    failure_reason: string | null;
    created_at: Date;
  }>`
    select e.id::text as id, t.id::text as trigger_id, t.name as lane, t.kind, e.delivery_id::text as delivery_id, e.failure_reason,
           coalesce(e.dispatched_at, e.occurred_at) as created_at
    from automations.trigger t
    join automations.trigger_event e on e.trigger_id = t.id::text and e.team_id = t.team_id
    where t.team_id = ${teamId}::uuid and t.movement_id = ${movementId}::uuid and e.status in ('suppressed', 'failed')
      and not exists (select 1 from automations.trigger_run r where r.trigger_event_id = e.id)
    order by 7 desc limit 50`.execute(exec);
  const deliveryIds = [...runs.map((run) => run.delivery_id), ...[...facts, ...receipts].flatMap((row) => (row.delivery_id === null ? [] : [row.delivery_id]))];
  const keys = await eventKeysOf(teamId, [...new Set(deliveryIds)]);
  // A run does not record which event started it: it is known only of a delivery that brought one.
  const indexOfRun = (deliveryId: string | null): number | null => (deliveryId !== null && keys.get(deliveryId)?.length === 1 ? 0 : null);
  const indexOfFact = (deliveryId: string | null, arrival: string): number | null => {
    const index = deliveryId === null ? -1 : (keys.get(deliveryId)?.indexOf(arrival) ?? -1);
    return index === -1 ? null : index;
  };
  const items: MovementEventItem[] = [
    ...runs.map((run): MovementEventItem => ({
      id: run.id,
      lane: run.lane,
      triggerId: run.trigger_id,
      deliveryId: run.delivery_id,
      arrivalIndex: indexOfRun(run.delivery_id),
      adapterType: run.kind,
      status: run.status === 'failed' ? 'run_failed' : 'ran',
      failureReason: run.failure_reason,
      attempt: null,
      occurredAt: run.created_at,
      createdAt: run.created_at,
    })),
    ...facts.map((fact): MovementEventItem => ({
      id: `${fact.pipeline}|${fact.arrival}|${fact.attempt}`,
      lane: fact.lane,
      triggerId: fact.trigger_id,
      deliveryId: fact.delivery_id,
      arrivalIndex: indexOfFact(fact.delivery_id, fact.arrival),
      adapterType: fact.kind,
      status: fact.waiting ? 'waiting_for_host' : 'not_judged',
      failureReason: fact.reason,
      attempt: fact.attempt,
      occurredAt: fact.noted_at,
      createdAt: fact.noted_at,
    })),
    ...receipts.map((receipt): MovementEventItem => ({
      id: receipt.id,
      lane: receipt.lane,
      triggerId: receipt.trigger_id,
      deliveryId: receipt.delivery_id,
      arrivalIndex: indexOfRun(receipt.delivery_id),
      adapterType: receipt.kind,
      status: 'does_not_fire',
      failureReason: receipt.failure_reason,
      attempt: null,
      occurredAt: receipt.created_at,
      createdAt: receipt.created_at,
    })),
  ];
  return items.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, 50);
}
