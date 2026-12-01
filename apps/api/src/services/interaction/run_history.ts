// The team's run history: every run, live and past, newest first, for the Runs
// page and Home's failed runs. One SQL projection reads only the few values a
// row shows; the run's `steps` and `trigger_payload` (the heavy trace and the
// arrival, which can hold an email body) are read inside Postgres and never
// leave it. Pages by keyset (started_at, id), so a page stays exact while new
// runs arrive, and fills to its limit past runs the caller may not read.

import { sql } from 'kysely';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import type { TeamId } from '../../generated/kysely/core/Team';
import type { TriggerRunId } from '../../generated/kysely/automations/TriggerRun';

import { getAutomationsQb } from '../../lib/kysely';
import { runCostSummaries } from '../../lib/llm_usage';
import { isWriteEffect } from 'movement-engine/public/trace';
import { carriedRunTriggerId } from '../translation_graph/movement/carried_names';
import { automationRefs, deriveWaitingOn } from './observability';
import {
  firedByPhrase,
  isRerunnable,
  summariseWrites,
  type RunOutcome,
  type WriteGlance,
} from './run_phrases';

export interface RunHistoryInput {
  automationId?: string;
  outcome?: 'all' | 'failed' | 'running';
  since?: string;
  cursor?: string;
  limit?: number;
}

export interface RunHistoryRow {
  runId: string;
  /** The movement's id; null for an lf run, which has no trigger row to resolve it from. */
  automationId: string | null;
  automationName: string;
  outcome: RunOutcome;
  dryRun: boolean;
  cancelRequested: boolean;
  /** What the run did, in words; empty while it is still running. */
  did: string;
  firedBy: string;
  startedAt: string;
  durationMs: number | null;
  costMicrodollars: number;
  failureReason: string | null;
  writesLanded: number;
  rerunnable: boolean;
  resumable: boolean;
}

export interface RunHistoryPage {
  rows: RunHistoryRow[];
  nextCursor: string | null;
}

const DEFAULT_LIMIT = 30;
const MAX_FETCHES = 10;

interface Cursor {
  startedAt: string;
  runId: string;
}

const cursorShape = z.object({ startedAt: z.string().datetime(), runId: z.string().uuid() });

export function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

export function decodeCursor(text: string): Cursor {
  const invalid = () => new TRPCError({ code: 'BAD_REQUEST', message: 'invalid cursor' });
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
  } catch {
    throw invalid();
  }
  const parsed = cursorShape.safeParse(json);
  if (!parsed.success) throw invalid();
  return parsed.data;
}

/**
 * Fill one page: fetch past the cursor, keep what the caller may read, and go
 * on fetching until the page is full (or the rows run out) so hidden rows never
 * leave a short page with a cursor. The cursor is the last row returned, so the
 * next page resumes exactly after it.
 */
export async function fillPage<T extends { runId: string; startedAt: string }>(input: {
  limit: number;
  fetch: (after: Cursor | null, count: number) => Promise<T[]>;
  visible: (rows: T[]) => Promise<T[]>;
}): Promise<{ rows: T[]; nextCursor: string | null }> {
  const kept: T[] = [];
  let after: Cursor | null = null;
  let exhausted = false;
  for (let fetches = 0; fetches < MAX_FETCHES && kept.length <= input.limit && !exhausted; fetches += 1) {
    const batch = await input.fetch(after, input.limit + 1);
    kept.push(...(await input.visible(batch)));
    const last = batch[batch.length - 1];
    if (last === undefined || batch.length < input.limit + 1) exhausted = true;
    else after = { startedAt: last.startedAt, runId: last.runId };
  }
  if (kept.length > input.limit) {
    const rows = kept.slice(0, input.limit);
    const last = rows[rows.length - 1]!;
    return { rows, nextCursor: encodeCursor({ startedAt: last.startedAt, runId: last.runId }) };
  }
  return { rows: kept, nextCursor: exhausted || after === null ? null : encodeCursor(after) };
}

export interface RawRunRow {
  id: string;
  trigger_id: string;
  host: string;
  status: string;
  dry_run: boolean;
  started_at: Date;
  completed_at: Date | null;
  failed_at: Date | null;
  failure_reason: string | null;
  cancel_requested_at: Date | null;
  delivery_id: string | null;
  adapter_type: string | null;
  edge: string | null;
  who: string | null;
  kind: string | null;
  writes_glance: WriteGlance[];
}

interface RunFilter {
  teamId: string;
  automationId?: string;
  outcome?: 'all' | 'failed' | 'running';
  since?: string;
  after?: Cursor | null;
  runIds?: string[];
  count: number;
}

/** The trigger ids, versions and lf name that make a run an automation's. */
async function automationScope(teamId: string, automationId: string) {
  const exec = getAutomationsQb(['trigger', 'movement']);
  const movement = await getAutomationsQb(['movement'])
    .selectFrom('movement')
    .where('id', '=', automationId as never)
    .where('team_id', '=', teamId as TeamId)
    .select('name')
    .executeTakeFirst();
  if (movement === undefined) return null;
  const { rows } = await sql<{ id: string }>`
    select id::text as id from automations.trigger where team_id = ${teamId}::uuid and movement_id = ${automationId}::uuid
  `.execute(exec);
  return { name: movement.name, triggerIds: [...rows.map((r) => r.id), carriedRunTriggerId(automationId)] };
}

/**
 * One page of rows, straight from Postgres. The projection never selects
 * `steps` or `trigger_payload` as columns: `writes_glance` and the four arrival
 * values are computed from them inside the query, for the page's rows only.
 */
export async function fetchRunHistoryRows(input: RunFilter): Promise<RawRunRow[]> {
  const scope = input.automationId === undefined ? undefined : await automationScope(input.teamId, input.automationId);
  if (scope === null) return [];

  const conditions = [sql`team_id = ${input.teamId}::uuid`];
  if (input.runIds !== undefined) {
    if (input.runIds.length === 0) return [];
    conditions.push(sql`id in (${sql.join(input.runIds.map((id) => sql`${id}::uuid`))})`);
  }
  if (input.outcome === 'failed') conditions.push(sql`status = 'failed'`);
  if (input.outcome === 'running') conditions.push(sql`status in ('running', 'parked')`);
  if (input.since !== undefined) conditions.push(sql`started_at >= ${input.since}::timestamptz`);
  if (input.after) conditions.push(sql`(started_at, id) < (${input.after.startedAt}::timestamptz, ${input.after.runId}::uuid)`);
  if (scope !== undefined && input.automationId !== undefined) {
    conditions.push(sql`(
      trigger_id in (${sql.join(scope.triggerIds)})
      or movement_version_id in (select id from automations.movement_version where movement_id = ${input.automationId}::uuid)
      or (host = 'lf' and trigger_payload->>'movement' = ${scope.name})
    )`);
  }

  const exec = getAutomationsQb(['trigger_run']);
  const { rows } = await sql<RawRunRow>`
    with page as (
      select id, trigger_id, host, status, dry_run, started_at, completed_at, failed_at, failure_reason,
             cancel_requested_at, delivery_id, steps, trigger_payload
      from automations.trigger_run
      where ${sql.join(conditions, sql` and `)}
      order by started_at desc, id desc
      limit ${input.count}
    )
    select
      r.id::text as id, r.trigger_id, r.host, r.status, r.dry_run, r.started_at, r.completed_at, r.failed_at,
      r.failure_reason, r.cancel_requested_at, r.delivery_id::text as delivery_id,
      r.trigger_payload #>> '{adapterType}' as adapter_type,
      r.trigger_payload #>> '{arrival,edge}' as edge,
      coalesce(r.trigger_payload #>> '{arrival,landing,fields,From}', r.trigger_payload #>> '{arrival,landing,fields,Automation}') as who,
      r.trigger_payload #>> '{arrival,landing,fields,Kind}' as kind,
      coalesce((
        select jsonb_agg(jsonb_build_object(
          'a', p->>'adapterType',
          't', p->>'recordType',
          'k', coalesce(p->>'kind', p->>'outcome', case when p->>'created' = 'true' then 'create' else 'update' end),
          'c', coalesce((p->>'committed')::boolean, not r.dry_run)))
        from jsonb_array_elements(case when jsonb_typeof(r.steps) = 'array' then r.steps else '[]'::jsonb end) s
        cross join lateral jsonb_array_elements(
          case when jsonb_typeof(s->'appliedActionPlans') = 'array' then s->'appliedActionPlans' else '[]'::jsonb end) p
      ), '[]'::jsonb) as writes_glance
    from page r
    order by r.started_at desc, r.id desc
  `.execute(exec);
  return rows;
}

function outcomeOf(status: string): RunOutcome {
  switch (status) {
    case 'running':
      return 'running';
    case 'parked':
      return 'paused';
    case 'success':
      return 'succeeded';
    case 'partial':
      return 'partial';
    default:
      return 'failed';
  }
}

/** What the page's parked runs are waiting on: one grouped read, never the park's state. */
async function parkReasons(runIds: string[]): Promise<Map<string, string[]>> {
  const byRun = new Map<string, string[]>();
  if (runIds.length === 0) return byRun;
  const leaves = await getAutomationsQb(['parked_run'])
    .selectFrom('parked_run')
    .where('run_id', 'in', runIds as TriggerRunId[])
    .where('status', '=', 'parked')
    .select(['run_id', 'park_reason'])
    .execute();
  for (const leaf of leaves) {
    const id = String(leaf.run_id);
    byRun.set(id, [...(byRun.get(id) ?? []), leaf.park_reason]);
  }
  return byRun;
}

/** Names, cost and the words of each row; the hydration both the list and Home share. */
async function hydrate(raw: RawRunRow[]): Promise<RunHistoryRow[]> {
  if (raw.length === 0) return [];
  const [refs, costs, reasons] = await Promise.all([
    automationRefs(raw.map((r) => r.trigger_id)),
    runCostSummaries(raw.map((r) => r.id as TriggerRunId)),
    parkReasons(raw.filter((r) => r.status === 'parked').map((r) => r.id)),
  ]);
  return raw.map((r) => {
    const outcome = outcomeOf(r.status);
    const ref = refs.get(r.trigger_id);
    const finishedAt = r.completed_at ?? r.failed_at;
    return {
      runId: r.id,
      automationId: ref?.id ?? null,
      automationName: ref?.name ?? 'an automation',
      outcome,
      dryRun: r.dry_run,
      cancelRequested: r.cancel_requested_at !== null,
      did: outcome === 'running' ? '' : summariseWrites({ outcome, dryRun: r.dry_run, writes: r.writes_glance }),
      firedBy: firedByPhrase({ adapterType: r.adapter_type, edge: r.edge, who: r.who, kind: r.kind }),
      startedAt: r.started_at.toISOString(),
      durationMs: finishedAt === null ? null : finishedAt.getTime() - r.started_at.getTime(),
      costMicrodollars: costs.get(r.id)?.costMicrodollars ?? 0,
      failureReason: r.failure_reason,
      writesLanded: r.dry_run ? 0 : r.writes_glance.filter((w) => w.c && isWriteEffect({ kind: w.k })).length,
      rerunnable: isRerunnable({ outcome, deliveryId: r.delivery_id, adapterType: r.adapter_type }),
      resumable: outcome === 'paused' && deriveWaitingOn(reasons.get(r.id) ?? []) === 'limit',
    };
  });
}

/** The team's runs, newest first, hiding what `visible` hides and still filling the page. */
export async function listRunHistory(input: {
  teamId: string;
  input: RunHistoryInput;
  visible: (rows: { runId: string }[]) => Promise<{ runId: string }[]>;
}): Promise<RunHistoryPage> {
  const limit = input.input.limit ?? DEFAULT_LIMIT;
  const start = input.input.cursor === undefined ? null : decodeCursor(input.input.cursor);
  const page = await fillPage({
    limit,
    fetch: async (after, count) =>
      (
        await fetchRunHistoryRows({
          teamId: input.teamId,
          automationId: input.input.automationId,
          outcome: input.input.outcome,
          since: input.input.since,
          after: after ?? start,
          count,
        })
      ).map((raw) => ({ runId: raw.id, startedAt: raw.started_at.toISOString(), raw })),
    visible: async (rows) => {
      const allowed = new Set((await input.visible(rows)).map((r) => r.runId));
      return rows.filter((r) => allowed.has(r.runId));
    },
  });
  return { rows: await hydrate(page.rows.map((r) => r.raw)), nextCursor: page.nextCursor };
}

/** The same rows for known run ids (Home's failed cards), newest first. */
export async function runHistoryRowsFor(teamId: string, runIds: string[]): Promise<RunHistoryRow[]> {
  return hydrate(await fetchRunHistoryRows({ teamId, runIds, count: Math.max(runIds.length, 1) }));
}
