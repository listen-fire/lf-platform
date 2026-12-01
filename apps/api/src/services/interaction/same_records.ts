// Before a run is run again: did another run write the same records around the
// same time? A re-run repeats every step that landed, messages included, so the
// confirmation says so. The written records are kept by `recordWrite`, the one
// place every write of either host passes, for 30 days.

import { sql } from 'kysely';

import { getAutomationsQb } from '../../lib/kysely';
import { runHistoryRowsFor } from './run_history';

export interface SameRecordsRun {
  runId: string;
  automationId: string | null;
  automationName: string;
  at: string;
  sharedRecords: number;
}

const KEPT_DAYS = 30;

export function recordsKept(startedAt: Date, now: Date = new Date()): boolean {
  return startedAt.getTime() >= now.getTime() - KEPT_DAYS * 24 * 60 * 60 * 1000;
}

/** The runs that wrote a record this run wrote, within an hour of it, oldest first. */
export async function sameRecordsRuns(input: {
  teamId: string;
  runId: string;
  visible?: (rows: { runId: string }[]) => Promise<{ runId: string }[]>;
}): Promise<SameRecordsRun[]> {
  const { rows } = await sql<{ run_id: string; shared: number; first_at: Date }>`
    select o.run_id, count(*)::int as shared, min(o.at) as first_at
    from automations.run_written_record r
    join automations.run_written_record o
      on o.team_id = r.team_id and o.adapter = r.adapter and o.record_type = r.record_type and o.external_id = r.external_id
     and o.run_id <> r.run_id and o.at between r.at - interval '1 hour' and r.at + interval '1 hour'
    where r.team_id = ${input.teamId}::uuid and r.run_id = ${input.runId}::text
    group by o.run_id
    order by min(o.at)`.execute(getAutomationsQb(['run_written_record']));
  const uuid = /^[0-9a-f-]{36}$/i;
  const known = rows.filter((row) => uuid.test(row.run_id));
  if (known.length === 0) return [];
  const described = new Map((await runHistoryRowsFor(input.teamId, known.map((r) => r.run_id))).map((r) => [r.runId, r]));
  const traced = known.flatMap((row) => {
    const run = described.get(row.run_id);
    return run === undefined ? [] : [{ runId: row.run_id, automationId: run.automationId, automationName: run.automationName, at: row.first_at.toISOString(), sharedRecords: row.shared }];
  });
  if (input.visible === undefined) return traced;
  const allowed = new Set((await input.visible(traced)).map((r) => r.runId));
  return traced.filter((r) => allowed.has(r.runId));
}
