/**
 * Seed the dev-loop team's run history, so the Runs page and Home have rows to
 * show: one live run, a few that succeeded (one wrote ten records, one sent a
 * Slack message, one wrote nothing), one started by hand, one failed an hour
 * ago, one failed two days ago, spread over the last 24 hours.
 *
 *   pnpm dev:seed:runs --movement <id> [--delivery <id>]
 *
 * With `--delivery`, the recent failed run names that delivery and fired on a
 * Slack message, so its Re-run runs the stored event.
 */
import './_profile_loader';

import { randomUUID } from 'node:crypto';

import type { TeamId } from '../../generated/kysely/core/Team';
import type { TriggerRunId } from '../../generated/kysely/automations/TriggerRun';

import { getAutomationsQb } from '../../lib/kysely';
import { carriedRunTriggerId } from '../../services/translation_graph/movement/carried_names';
import { ensureDevLoopTeam } from './_lib';

function flag(name: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`);
  return at === -1 ? undefined : process.argv[at + 1];
}

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

const plan = (adapterType: string, recordType: string) => ({ adapterType, recordType, created: true, committed: true, kind: 'create' });
const stepOf = (plans: ReturnType<typeof plan>[]) => ({ tgId: 'seed', status: 'success', appliedActionPlans: plans, diagnostics: { trace: [] }, errors: [] });
const slackArrival = (from: string) => ({ adapterType: 'slack', arrival: { edge: 'Messages', landing: { fields: { From: from } } } });

interface SeedRun {
  status: string;
  startedAt: Date;
  /** Seconds it ran; absent for a live run. */
  took?: number;
  payload: Record<string, unknown>;
  steps: unknown[];
  failureReason?: string;
  deliveryId?: string;
}

async function main(): Promise<void> {
  const movementId = flag('movement');
  if (movementId === undefined) throw new Error('usage: pnpm dev:seed:runs --movement <id> [--delivery <id>]');
  const deliveryId = flag('delivery');
  const { teamId } = await ensureDevLoopTeam();

  const trigger = await getAutomationsQb(['trigger'])
    .selectFrom('trigger')
    .where('movement_id', '=', movementId as never)
    .where('team_id', '=', teamId as TeamId)
    .select('id')
    .executeTakeFirst();
  const triggerId = trigger === undefined ? carriedRunTriggerId(movementId) : String(trigger.id);

  const runs: SeedRun[] = [
    { status: 'running', startedAt: ago(1), payload: slackArrival('priya@example.com'), steps: [] },
    { status: 'success', startedAt: ago(39), took: 167, payload: slackArrival('sam@example.com'), steps: [stepOf(Array.from({ length: 10 }, () => plan('affinity', 'Organization')))] },
    { status: 'success', startedAt: ago(49), took: 3, payload: slackArrival('lee@example.com'), steps: [stepOf([plan('slack', 'Message')])] },
    {
      status: 'failed',
      startedAt: ago(58),
      took: 271,
      payload: slackArrival('nassim@example.com'),
      steps: [stepOf(Array.from({ length: 3 }, () => plan('affinity', 'Person')))],
      failureReason: 'Affinity refused a write: field value "Nassim Moualek" already exists on field 3005667',
      deliveryId,
    },
    { status: 'success', startedAt: ago(7 * 60), took: 12, payload: slackArrival('lee@example.com'), steps: [] },
    { status: 'success', startedAt: ago(9 * 60), took: 2, payload: { adapterType: 'manual' }, steps: [] },
    {
      status: 'failed',
      startedAt: ago(2 * 24 * 60),
      took: 60,
      payload: slackArrival('old@example.com'),
      steps: [stepOf([plan('affinity', 'Person')])],
      failureReason: 'Affinity refused a write: rate limited',
    },
  ];

  for (const run of runs) {
    const finished = run.took === undefined ? null : new Date(run.startedAt.getTime() + run.took * 1000);
    await getAutomationsQb(['trigger_run'])
      .insertInto('trigger_run')
      .values({
        id: randomUUID() as TriggerRunId,
        team_id: teamId as TeamId,
        trigger_id: triggerId,
        trigger_type: 'webhook',
        status: run.status,
        started_at: run.startedAt,
        completed_at: run.status === 'success' ? finished : null,
        failed_at: run.status === 'failed' ? finished : null,
        failure_reason: run.failureReason ?? null,
        delivery_id: run.deliveryId ?? null,
        trigger_payload: JSON.stringify(run.payload),
        steps: JSON.stringify(run.steps),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
      .execute();
  }
  console.log(JSON.stringify({ teamId, triggerId, seeded: runs.length }, null, 2));
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
