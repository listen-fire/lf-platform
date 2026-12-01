/**
 * tRPC surface for the control tower (async user interaction chunk 7b, 3b/§5.6).
 * The operator surface that answers "what's waiting on a human, and what can I do
 * about it":
 *
 *   - listParkedRuns / listOpenAsks — pure reads over `trigger_run` +
 *     `interaction_request` (never the heavy `parked_run.state` blob).
 *   - answerAskOnBehalf / redeliverAsk / abortRun — operator actions, each
 *     delegating to the existing engine primitive (recordAnswer /
 *     redeliverAskDelivery / failRunAndCancelRequests). The operator is an authed
 *     user, so no token is involved.
 *
 * Everything is team-scoped via `userProcedure` + the service-layer ownership
 * checks (a cross-team id reads as not-found).
 *
 */

import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import type { TeamId } from '../../../generated/kysely/core/Team';
import type { AskId } from '../../../generated/kysely/asks/Ask';

import { currentContext } from '../../../services/context';
import { UserService } from '../../../services/user';
import { trpc } from '../trpc';
import { listParkedRuns, type ParkedRunSummary } from '../../../services/interaction/observability';
import { listRunHistory, type RunHistoryPage } from '../../../services/interaction/run_history';
import { recordsKept, sameRecordsRuns, type SameRecordsRun } from '../../../services/interaction/same_records';
import { planRerun } from '../../../services/interaction/rerun';
import { landedWritesOnlyFill, runPage, type RunPage } from '../../../services/interaction/run_page';
import { projectRunWrites, runWithEvent } from '../../../services/translation_graph/movement/run_now';
import { describeExecutedVersion } from '../../../services/translation_graph/movement/version_store';
import { isWriteEffect } from 'movement-engine/public/trace';
import { abortRun, resumeRun, runNotFound } from '../../../services/interaction/operator';
import { RunBusy } from '../../../services/movement_engine/run_lease';
import {
  listAskRecordsForTeam,
  answerAskRecordForTeam,
  questionNotFound,
  type AskRecordSummary,
} from '../../../services/interaction/ask_records';
import { userProcedure as sharedUserProcedure } from '../procedures';
import { decidesEach, readableOwned, unseen, type Decision } from '../../access_route';
import { cannotChange } from '../access';
import { Whose } from '../../../services/access/whose';
import { readableRuns } from '../readable_runs';

/** Refuse an operator action on a run the caller may not change, as for a run that is not there. */
async function assertChangesRun(runId: string, teamId: string): Promise<void> {
  const owner = await Whose.automationOfRun({ runId, teamIds: [teamId] });
  if (owner === undefined || (await cannotChange(owner.automationId))) throw runNotFound(runId);
}

export interface LandedWrite {
  /** `adapter:RecordType` */
  target: string;
  action: string;
  externalId: string | null;
}

export type RerunPreview =
  | {
      ok: true;
      automationId: string;
      automationName: string;
      willRunVersion: number | null;
      ranVersion: number | null;
      landed: LandedWrite[];
      sameRecords: SameRecordsRun[];
      recordsKept: boolean;
      /** Every write the run landed only filled empty fields. */
      fillsOnly: boolean;
    }
  | { ok: false; refusal: string };

export type RerunResult = { ok: true; runIds: string[]; automationName: string } | { ok: false; refusal: string };

const controlTowerRouter = (procedure: typeof trpc.procedure) => {
  const userProcedure = sharedUserProcedure(procedure);

  return trpc.router({
    /** Every parked run for the team — what's waiting, on what automation, since
     *  when, and how many asks it's still waiting on. */
    listParkedRuns: userProcedure.query(async (): Promise<ParkedRunSummary[]> => {
      const ctx = currentContext();
      return readableRuns(await listParkedRuns(ctx.user.teamId as TeamId), ctx.user.teamId);
    }),

    /** The team's questions on the ask store — open ones (answerable in place)
     *  and recently settled ones. */
    listAskRecords: userProcedure.query(async (): Promise<AskRecordSummary[]> => {
      const ctx = currentContext();
      const asks = await listAskRecordsForTeam(ctx.user.teamId as TeamId);
      const owners = await Whose.automationsOfAsks({ askIds: asks.map((a) => a.askId), teamIds: [ctx.user.teamId] });
      return readableOwned(asks, { owners, keyOf: (a) => a.askId, teamIds: [ctx.user.teamId] });
    }),

    /** Answer a new-store question in place — the same lattice transition every
     *  door drives (link page, Slack buttons, MCP). The answer is validated
     *  against the question's answer type, then any run waiting on it resumes. */
    answerAskRecord: userProcedure
      .input(z.object({ askId: z.string().min(1), answer: z.unknown().optional() }))
      .mutation(async ({ input }): Promise<{ askId: string; state: string }> => {
        const ctx = currentContext();
        const owner = await Whose.automationOfAsk({ askId: input.askId, teamIds: [ctx.user.teamId] });
        if (owner === undefined || (await unseen(owner.automationId))) throw questionNotFound();
        return answerAskRecordForTeam({
          askId: input.askId as unknown as AskId,
          answer: input.answer,
          teamId: ctx.user.teamId as TeamId,
        });
      }),

    /** Cancel a parked/running run and all its open asks (§5.7 manual abort). */
    abortRun: userProcedure
      .input(z.object({ runId: z.string().min(1) }))
      .mutation(async ({ input }): Promise<{ runId: string }> => {
        const ctx = currentContext();
        await assertChangesRun(input.runId, ctx.user.teamId);
        const user = await UserService.getById(ctx.user.id);
        return abortRun({
          runId: input.runId,
          teamId: ctx.user.teamId as TeamId,
          abortedBy: user.username ?? user.email ?? undefined,
        });
      }),

    /** Resume a run paused at its cost limit: every branch it suspended carries
     *  on, with the run's usage reset. */
    resumeRun: userProcedure
      .input(z.object({ runId: z.string().min(1) }))
      .mutation(async ({ input }): Promise<{ runId: string; resumed: number }> => {
        const ctx = currentContext();
        await assertChangesRun(input.runId, ctx.user.teamId);
        try {
          return await resumeRun({ runId: input.runId, teamId: ctx.user.teamId as TeamId });
        } catch (err) {
          if (err instanceof RunBusy) throw new TRPCError({ code: 'CONFLICT', message: err.message });
          throw err;
        }
      }),

    /** The team's runs, live and past, newest first, a page at a time: the Runs
     *  page, and Home's failed runs. Runs of an automation the caller may not
     *  read are left out, and a page is still filled past them. */
    listRunHistory: userProcedure
      .input(
        z.object({
          automationId: z.string().uuid().optional(),
          outcome: z.enum(['all', 'failed', 'running']).optional(),
          since: z.string().datetime().optional(),
          cursor: z.string().optional(),
          limit: z.number().int().min(1).max(50).optional(),
        }),
      )
      .query(async ({ input }): Promise<RunHistoryPage> => {
        const ctx = currentContext();
        return listRunHistory({
          teamId: ctx.user.teamId,
          input,
          visible: (rows) => readableRuns(rows, ctx.user.teamId),
        });
      }),

    /** A run's page: a debugger over its recorded steps, or a summary of an older run. */
    runPage: userProcedure
      .input(z.object({ runId: z.string().min(1) }))
      .query(async ({ input }): Promise<RunPage> => {
        const ctx = currentContext();
        const notFound = () => new TRPCError({ code: 'NOT_FOUND', message: 'Run not found.' });
        const owner = await Whose.automationOfRun({ runId: input.runId, teamIds: [ctx.user.teamId] });
        if (owner === undefined || (await unseen(owner.automationId))) throw notFound();
        const page = await runPage({
          teamId: ctx.user.teamId,
          runId: input.runId,
          canRead: async (automationId) => !(await unseen(automationId)),
        });
        if (page === null) throw notFound();
        return page;
      }),

    /** What running a finished run again would do: the version, and what the run already landed. Or why it cannot. */
    rerunPreview: userProcedure
      .input(z.object({ runId: z.string().min(1) }))
      .query(async ({ input }): Promise<RerunPreview> => {
        const ctx = currentContext();
        const plan = await planRerun({ teamId: ctx.user.teamId, runId: input.runId });
        if (!plan.ok) return plan;
        if (await unseen(plan.automationId)) return { ok: false, refusal: 'Run not found.' };
        const version = await describeExecutedVersion({ versionId: plan.run.movement_version_id });
        const landed = projectRunWrites(plan.run.steps, plan.run.dry_run)
          .writes.filter((w) => w.committed && isWriteEffect({ kind: w.action }))
          .map((w): LandedWrite => ({ target: w.target, action: w.action, externalId: w.externalId ?? null }));
        return {
          ok: true,
          automationId: plan.automationId,
          automationName: plan.automationName,
          willRunVersion: version?.currentNumber ?? null,
          ranVersion: version?.number ?? null,
          landed,
          sameRecords: await sameRecordsRuns({
            teamId: ctx.user.teamId,
            runId: input.runId,
            visible: (rows) => readableRuns(rows, ctx.user.teamId),
          }),
          recordsKept: recordsKept(plan.run.started_at),
          fillsOnly: landedWritesOnlyFill(plan.run.steps),
        };
      }),

    /** Run a finished run's stored event again. A write on the automation; refusals come back in words. */
    rerun: userProcedure
      .input(z.object({ runId: z.string().min(1) }))
      .mutation(async ({ input }): Promise<RerunResult> => {
        const ctx = currentContext();
        const plan = await planRerun({ teamId: ctx.user.teamId, runId: input.runId });
        if (!plan.ok) return plan;
        if (await cannotChange(plan.automationId)) return { ok: false, refusal: 'Run not found.' };
        const started = await runWithEvent({
          teamId: ctx.user.teamId,
          automationId: plan.automationId,
          deliveryId: plan.deliveryId,
          arrivalIndex: 0,
          by: { userId: ctx.user.id, ...(ctx.user.apiKeyId !== undefined ? { credentialId: ctx.user.apiKeyId } : {}) },
        });
        if (!started.ok) return { ok: false, refusal: started.errors.join(' ') };
        return { ok: true, runIds: started.runIds, automationName: started.movementName };
      }),
  });
};

const READS: Decision = { thing: 'automation', verb: 'read' };
const WRITES: Decision = { thing: 'automation', verb: 'write' };

// Answering a review needs read; stopping or resuming a run needs write.
decidesEach('controlTower', {
  listParkedRuns: READS,
  listAskRecords: READS,
  answerAskRecord: READS,
  abortRun: WRITES,
  resumeRun: WRITES,
  listRunHistory: READS,
  runPage: READS,
  rerunPreview: READS,
  rerun: WRITES,
});

export { controlTowerRouter };
