// The team's run history against a REAL database: what the list reads, what it
// never reads, how it pages and who may see which row.

import { randomUUID } from 'node:crypto';

import type { TeamId } from '../../../generated/kysely/core/Team';

import { cleanupTeam } from '../../../test/harness/cleanup';
import { answerFor } from '../../lf_store/answer';
import { fetchRunHistoryRows, listRunHistory } from '../run_history';
import { makeListen, makeMovement, makeRun, makeTeam, stepOf } from './run_history_fixtures';

const everything = async <T>(rows: T[]) => rows;
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

describe('listRunHistory', () => {
  let teamId: TeamId;

  beforeEach(async () => {
    teamId = await makeTeam();
  });
  afterEach(async () => {
    await cleanupTeam(teamId);
  });

  it('a team with no runs is an empty page', async () => {
    expect(await listRunHistory({ teamId, input: {}, visible: everything })).toEqual({ rows: [], nextCursor: null });
  });

  it('never selects the trace, the payload or the errors', async () => {
    const movement = await makeMovement(teamId, 'triage');
    const listen = await makeListen(teamId, movement, 'gmail');
    await makeRun(teamId, {
      triggerId: listen,
      status: 'failed',
      steps: [stepOf([{ adapterType: 'affinity', recordType: 'Person' }, { adapterType: 'affinity', recordType: 'Person' }], ['SENTINEL_TRACE'.repeat(1000)])],
      payload: { adapterType: 'gmail', arrival: { edge: 'Messages', landing: { fields: { From: 'sam@x.com', Body: 'SENTINEL_BODY' } } } },
    });
    const raw = await fetchRunHistoryRows({ teamId, count: 5 });
    expect(Object.keys(raw[0]!)).toEqual([
      'id', 'trigger_id', 'host', 'status', 'dry_run', 'started_at', 'completed_at', 'failed_at', 'failure_reason',
      'cancel_requested_at', 'delivery_id', 'adapter_type', 'edge', 'who', 'kind', 'writes_glance',
    ]);
    const page = await listRunHistory({ teamId, input: {}, visible: everything });
    expect(JSON.stringify(page)).not.toContain('SENTINEL');
  });

  it('lists newest first, with the failed run in words', async () => {
    const movement = await makeMovement(teamId, 'triage');
    const listen = await makeListen(teamId, movement, 'gmail');
    const delivery = randomUUID();
    await makeRun(teamId, { triggerId: listen, status: 'running', startedAt: minutesAgo(1) });
    const failed = await makeRun(teamId, {
      triggerId: listen,
      status: 'failed',
      startedAt: minutesAgo(30),
      failedAt: minutesAgo(29),
      failureReason: 'Affinity refused a write',
      deliveryId: delivery,
      steps: [stepOf([{ adapterType: 'affinity', recordType: 'Person' }, { adapterType: 'affinity', recordType: 'Person' }])],
      payload: { adapterType: 'gmail', arrival: { edge: 'Messages', landing: { fields: { From: 'sam@x.com' } } } },
    });
    await makeRun(teamId, { triggerId: listen, status: 'success', startedAt: minutesAgo(60), completedAt: minutesAgo(59) });

    const all = await listRunHistory({ teamId, input: {}, visible: everything });
    expect(all.rows.map((r) => r.outcome)).toEqual(['running', 'failed', 'succeeded']);
    expect(all.rows[0]).toMatchObject({ automationName: 'triage', automationId: movement, did: '', durationMs: null, rerunnable: false });

    const onlyFailed = await listRunHistory({ teamId, input: { outcome: 'failed' }, visible: everything });
    expect(onlyFailed.rows).toEqual([
      expect.objectContaining({
        runId: failed,
        outcome: 'failed',
        writesLanded: 2,
        did: 'stopped after 2 records written',
        firedBy: 'from a Gmail message from sam@x.com',
        failureReason: 'Affinity refused a write',
        rerunnable: true,
        durationMs: 60_000,
      }),
    ]);
    const running = await listRunHistory({ teamId, input: { outcome: 'running' }, visible: everything });
    expect(running.rows).toHaveLength(1);
  });

  it('a run with no delivery, or started by hand, is not re-runnable', async () => {
    const movement = await makeMovement(teamId, 'triage');
    const listen = await makeListen(teamId, movement);
    await makeRun(teamId, { triggerId: listen, status: 'failed', payload: { adapterType: 'gmail' } });
    await makeRun(teamId, { triggerId: listen, status: 'failed', deliveryId: randomUUID(), payload: { adapterType: 'manual' } });
    const { rows } = await listRunHistory({ teamId, input: {}, visible: everything });
    expect(rows.map((r) => r.rerunnable)).toEqual([false, false]);
  });

  it('filters by automation, a carried Run now included', async () => {
    const triage = await makeMovement(teamId, 'triage');
    const recap = await makeMovement(teamId, 'recap');
    const triageRun = await makeRun(teamId, { triggerId: await makeListen(teamId, triage) });
    const carried = await makeRun(teamId, { triggerId: triage });
    await makeRun(teamId, { triggerId: await makeListen(teamId, recap) });
    const { rows } = await listRunHistory({ teamId, input: { automationId: triage }, visible: everything });
    expect(rows.map((r) => r.runId).sort()).toEqual([triageRun, carried].sort());
  });

  it('pages by cursor without repeating or skipping a run', async () => {
    const listen = await makeListen(teamId, await makeMovement(teamId, 'triage'));
    const made: string[] = [];
    for (let i = 0; i < 5; i += 1) made.push(await makeRun(teamId, { triggerId: listen, startedAt: minutesAgo(10 - i) }));
    const first = await listRunHistory({ teamId, input: { limit: 2 }, visible: everything });
    const second = await listRunHistory({ teamId, input: { limit: 2, cursor: first.nextCursor! }, visible: everything });
    const third = await listRunHistory({ teamId, input: { limit: 2, cursor: second.nextCursor! }, visible: everything });
    expect([...first.rows, ...second.rows, ...third.rows].map((r) => r.runId)).toEqual([...made].reverse());
    expect(third.nextCursor).toBeNull();
  });

  it('leaves out runs the caller may not read and still fills the page', async () => {
    const listen = await makeListen(teamId, await makeMovement(teamId, 'triage'));
    const made: string[] = [];
    for (let i = 0; i < 4; i += 1) made.push(await makeRun(teamId, { triggerId: listen, startedAt: minutesAgo(10 - i) }));
    const hidden = new Set([made[3], made[2]]);
    const page = await listRunHistory({ teamId, input: { limit: 2 }, visible: async (rows) => rows.filter((r) => !hidden.has(r.runId)) });
    expect(page.rows.map((r) => r.runId)).toEqual([made[1], made[0]]);
  });

  it('a parked run is paused, and not resumable unless a limit holds it', async () => {
    const listen = await makeListen(teamId, await makeMovement(teamId, 'triage'));
    const run = await makeRun(teamId, { triggerId: listen, status: 'parked' });
    const { rows } = await listRunHistory({ teamId, input: { outcome: 'running' }, visible: everything });
    expect(rows).toEqual([expect.objectContaining({ runId: run, outcome: 'paused', resumable: false, cancelRequested: false })]);
  });

  it('a run whose listen is gone still shows, under a plain name', async () => {
    await makeRun(teamId, { triggerId: randomUUID(), status: 'running' });
    const { rows } = await listRunHistory({ teamId, input: {}, visible: everything });
    expect(rows[0]).toMatchObject({ automationName: 'an automation', automationId: null });
  });

  it('another team’s runs are never listed', async () => {
    const other = await makeTeam();
    try {
      await makeRun(other, { triggerId: randomUUID() });
      expect(await listRunHistory({ teamId, input: {}, visible: everything })).toEqual({ rows: [], nextCursor: null });
    } finally {
      await cleanupTeam(other);
    }
  });

  it('an lf run parked on a timer shows paused, named by its movement', async () => {
    const store = answerFor({ tenant: teamId });
    const call = (method: string, params: Record<string, unknown>) => store(method, params, {});
    const runId = randomUUID();
    await call('runs.start', { id: runId, file: 'welcome.lf', movement: 'welcome', startedAt: new Date().toISOString(), input: '{}' });
    const lease = (await call('leases.claim', { runId, ttlMs: 60_000 })) as { token: string };
    const wakeAt = new Date(Date.now() + 60 * 60_000).toISOString();
    await call('parks.commit', { runId, address: 's0', state: {}, fence: lease.token, park: { kind: 'timer', wakeAt } });

    const { rows } = await listRunHistory({ teamId, input: {}, visible: everything });
    expect(rows).toEqual([expect.objectContaining({ runId, outcome: 'paused', automationName: 'welcome', automationId: null, cancelRequested: false })]);
  });
});
