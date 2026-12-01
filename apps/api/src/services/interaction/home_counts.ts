// What Home counts over the runs of a set of listens, grouped in Postgres so
// no row per run leaves it.

import { sql } from 'kysely';

import { getAutomationsQb } from '../../lib/kysely';

export interface RunCounts {
  /** Runs in the last 24 hours, by listen, outcome and whole hours before now. */
  grouped: { trigger_id: string; status: string; hours_ago: number; runs: number }[];
  /** Distinct deliveries those runs came from. */
  events: number;
  /** The newest finished run of each listen, whenever it was. */
  lastRuns: { trigger_id: string; status: string; started_at: Date }[];
}

export async function runCountsOfListens(input: { teamId: string; triggerIds: string[]; now: Date; dayAgo: Date }): Promise<RunCounts> {
  if (input.triggerIds.length === 0) return { grouped: [], events: 0, lastRuns: [] };
  const exec = getAutomationsQb(['trigger_run']);
  const ids = sql.join(input.triggerIds);
  const { rows: grouped } = await sql<RunCounts['grouped'][number]>`
    select trigger_id, status,
           floor(extract(epoch from (${input.now}::timestamptz - started_at)) / 3600)::int as hours_ago,
           count(*)::int as runs
    from automations.trigger_run
    where team_id = ${input.teamId}::uuid and trigger_id in (${ids}) and started_at >= ${input.dayAgo}::timestamptz
    group by trigger_id, status, hours_ago`.execute(exec);
  const { rows: events } = await sql<{ events: number }>`
    select count(distinct delivery_id)::int as events
    from automations.trigger_run
    where team_id = ${input.teamId}::uuid and trigger_id in (${ids}) and started_at >= ${input.dayAgo}::timestamptz`.execute(exec);
  const { rows: lastRuns } = await sql<RunCounts['lastRuns'][number]>`
    select distinct on (trigger_id) trigger_id, status, started_at
    from automations.trigger_run
    where team_id = ${input.teamId}::uuid and trigger_id in (${ids}) and status in ('success', 'partial', 'failed')
    order by trigger_id, started_at desc`.execute(exec);
  return { grouped, events: events[0]?.events ?? 0, lastRuns };
}
