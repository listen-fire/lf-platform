/**
 * Home dashboard tRPC surface.
 *
 * One query, `getDashboard`, answers the three things Home shows:
 *
 *   - `numbers`     four counts over the last 24 hours (the same window as
 *                   the bars): automations listening, events heard, runs,
 *                   and runs that failed.
 *   - `failed`      the newest failed runs in that window, each with what it
 *                   landed before it stopped.
 *   - `automations` every readable automation that listens for something,
 *                   its listeners as the source says them, 24 hourly bars
 *                   of its runs, and when it last ran.
 *
 * The counts and the bars are trigger based (a run of a listen), so an lf
 * run, which has no trigger row, shows on Runs only. Everything is limited
 * to the automations the caller may read.
 */

import { sql } from 'kysely';

import type { TeamId } from '../../../generated/kysely/core/Team';
import type { MovementId } from '../../../generated/kysely/automations/Movement';

import { currentContext } from '../../../services/context';
import { trpc } from '../trpc';
import { getAutomationsQb } from '../../../lib/kysely';
import { notLeftover } from '../../../services/translation_graph/movement/store';
import { bucketHours, type HourBucket } from '../../../lib/automation/hour_buckets';
import { listenLinesOf, type ListenLine } from '../../../services/translation_graph/movement/listen_lines';
import { listenPauses } from '../../../services/inbound/listen_pause';
import { listRunHistory } from '../../../services/interaction/run_history';
import { userProcedure as sharedUserProcedure } from '../procedures';
import { decidesEach, readableAmong } from '../../access_route';
import { readableRuns } from '../readable_runs';

export type DashboardKind = 'empty' | 'live';

export type { HourBucket, ListenLine };

export interface FailedCard {
  runId: string;
  automationId: string | null;
  automationName: string;
  failedAt: string;
  firedBy: string;
  writesLanded: number;
  failureReason: string | null;
  rerunnable: boolean;
}

export interface DashboardAutomation {
  id: string;
  name: string;
  listeners: ListenLine[];
  /** 24 buckets, oldest first; the last is the latest hour. */
  hours: HourBucket[];
  lastRunAt: string | null;
  lastRunFailed: boolean;
}

export interface DashboardNumbers {
  listening: number;
  eventsToday: number;
  runsToday: number;
  failedToday: number;
}

export interface DashboardPayload {
  kind: DashboardKind;
  numbers: DashboardNumbers;
  /** The newest failed runs in the last 24 hours. */
  failed: FailedCard[];
  /** Failed runs in the window beyond those shown. */
  failedMore: number;
  /** Readable automations with at least one listener: newest last run first, then by name. */
  automations: DashboardAutomation[];
}

const FAILED_SHOWN = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

const NO_NUMBERS: DashboardNumbers = { listening: 0, eventsToday: 0, runsToday: 0, failedToday: 0 };

/** Mirrors the listeners panel: a routing key, a watched type, or a schedule. */
function configKeyOfTrigger(config: unknown): string | null {
  if (config === null || typeof config !== 'object') return null;
  for (const name of ['key', 'type', 'schedule']) {
    const value = (config as Record<string, unknown>)[name];
    if (typeof value === 'string') return value;
  }
  return null;
}

const homeRouter = (procedure: typeof trpc.procedure) => {
  const userProcedure = sharedUserProcedure(procedure);

  return trpc.router({
    getDashboard: userProcedure.query(async (): Promise<DashboardPayload> => {
      const ctx = currentContext();
      const teamId = ctx.user.teamId as TeamId;
      const now = new Date();
      const dayAgo = new Date(now.getTime() - DAY_MS);

      const listed = await getAutomationsQb(['trigger'])
        .selectFrom('trigger')
        .where('team_id', '=', teamId)
        .where(notLeftover)
        .select(['id', 'kind', 'config', 'movement_id'])
        .execute();
      if (listed.length === 0) {
        return { kind: 'empty', numbers: NO_NUMBERS, failed: [], failedMore: 0, automations: [] };
      }

      // Only what the caller may read is shown or counted. Whether the team has
      // made anything at all (above) is the team's, so it reads every listen.
      const readable = await readableAmong(listed, {
        automationOf: (t) => (t.movement_id === null ? null : String(t.movement_id)),
        teamIds: [teamId],
      });
      const triggers = readable.flatMap((t) => (t.movement_id === null ? [] : [{ ...t, movementId: String(t.movement_id) }]));
      const triggerIds = triggers.map((t) => String(t.id));

      const movementIds = [...new Set(triggers.map((t) => t.movementId))];
      const movements = movementIds.length
        ? await getAutomationsQb(['movement'])
            .selectFrom('movement')
            .where('id', 'in', movementIds as MovementId[])
            .where('team_id', '=', teamId)
            .select(['id', 'name', 'source'])
            .execute()
        : [];

      const exec = getAutomationsQb(['trigger_run']);
      const grouped = triggerIds.length
        ? (
            await sql<{ trigger_id: string; status: string; hours_ago: number; runs: number }>`
              select trigger_id, status,
                     floor(extract(epoch from (${now}::timestamptz - started_at)) / 3600)::int as hours_ago,
                     count(*)::int as runs
              from automations.trigger_run
              where team_id = ${teamId}::uuid and trigger_id in (${sql.join(triggerIds)}) and started_at >= ${dayAgo}::timestamptz
              group by trigger_id, status, hours_ago
            `.execute(exec)
          ).rows
        : [];
      const events = triggerIds.length
        ? (
            await sql<{ events: number }>`
              select count(distinct delivery_id)::int as events
              from automations.trigger_run
              where team_id = ${teamId}::uuid and trigger_id in (${sql.join(triggerIds)}) and started_at >= ${dayAgo}::timestamptz
            `.execute(exec)
          ).rows[0]?.events ?? 0
        : 0;
      const lastRuns = triggerIds.length
        ? (
            await sql<{ trigger_id: string; status: string; started_at: Date }>`
              select distinct on (trigger_id) trigger_id, status, started_at
              from automations.trigger_run
              where team_id = ${teamId}::uuid and trigger_id in (${sql.join(triggerIds)}) and status in ('success', 'partial', 'failed')
              order by trigger_id, started_at desc
            `.execute(exec)
          ).rows
        : [];

      const pauses = await listenPauses({ teamId, triggerIds: triggers.filter((t) => t.kind !== 'manual').map((t) => String(t.id)) });
      const listeningMovements = new Set(
        triggers.filter((t) => t.kind !== 'manual' && !pauses.has(String(t.id))).map((t) => t.movementId),
      );

      const automations: DashboardAutomation[] = movements.flatMap((movement) => {
        const id = String(movement.id);
        const own = triggers.filter((t) => t.movementId === id);
        const listeners = listenLinesOf(
          movement.source,
          own.map((t) => ({ kind: t.kind, configKey: configKeyOfTrigger(t.config) })),
        );
        if (listeners.length === 0) return [];
        const ownIds = new Set(own.map((t) => String(t.id)));
        const last = lastRuns
          .filter((r) => ownIds.has(r.trigger_id))
          .reduce<(typeof lastRuns)[number] | null>((newest, r) => (newest === null || r.started_at > newest.started_at ? r : newest), null);
        return [
          {
            id,
            name: movement.name,
            listeners,
            hours: bucketHours(
              grouped.filter((g) => ownIds.has(g.trigger_id)).map((g) => ({ hoursAgo: g.hours_ago, status: g.status, count: g.runs })),
            ),
            lastRunAt: last === null ? null : last.started_at.toISOString(),
            lastRunFailed: last?.status === 'failed',
          },
        ];
      });
      automations.sort((a, b) => (b.lastRunAt ?? '').localeCompare(a.lastRunAt ?? '') || a.name.localeCompare(b.name));

      const failedToday = grouped.filter((g) => g.status === 'failed').reduce((sum, g) => sum + g.runs, 0);
      const failedPage = await listRunHistory({
        teamId,
        input: { outcome: 'failed', since: dayAgo.toISOString(), limit: FAILED_SHOWN },
        visible: (rows) => readableRuns(rows, teamId),
      });
      const failed = failedPage.rows.map((run): FailedCard => ({
        runId: run.runId,
        automationId: run.automationId,
        automationName: run.automationName,
        failedAt: new Date(new Date(run.startedAt).getTime() + (run.durationMs ?? 0)).toISOString(),
        firedBy: run.firedBy,
        writesLanded: run.writesLanded,
        failureReason: run.failureReason,
        rerunnable: run.rerunnable,
      }));

      return {
        kind: 'live',
        numbers: {
          listening: listeningMovements.size,
          eventsToday: events,
          runsToday: grouped.reduce((sum, g) => sum + g.runs, 0),
          failedToday,
        },
        failed,
        failedMore: Math.max(0, failedToday - failed.length),
        automations,
      };
    }),
  });
};

decidesEach('home', { getDashboard: { thing: 'automation', verb: 'read' } });

export { homeRouter };
