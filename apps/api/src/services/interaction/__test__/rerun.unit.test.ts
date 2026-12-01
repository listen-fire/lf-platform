import { planRerun, type RerunDeps, type RerunRunRow } from '../rerun';

const base = { status: 'failed', delivery_id: 'd1', adapter_type: 'gmail', trigger_id: 't1', dry_run: false };

function args(run: Partial<RerunRunRow>, options: { eventCount?: number | null; paused?: string; replayOf?: string; owner?: { automationId: string | null } | undefined } = {}) {
  const deps: RerunDeps = {
    loadRun: async () => ({ id: 'r1', steps: [], movement_version_id: null, started_at: new Date(0), ...base, ...run }),
    ownerOf: async () => ('owner' in options ? options.owner : { automationId: 'a1' }),
    automationName: async () => 'triage',
    eventCountOf: async () => (options.eventCount === undefined ? 1 : options.eventCount),
    pausedBecause: async () => options.paused ?? null,
    replayOf: async () => options.replayOf ?? null,
  };
  return [{ teamId: 'team', runId: 'r1' }, deps] as const;
}

it('refuses a run that is still going', async () =>
  expect(await planRerun(...args({ status: 'running' }))).toEqual({ ok: false, refusal: 'This run is still going. Stop it or wait for it to finish.' }));
it('refuses a run started by hand', async () =>
  expect(await planRerun(...args({ adapter_type: 'manual' }))).toEqual({ ok: false, refusal: 'A run started by hand has no stored event. Start it again with Run now.' }));
it('refuses a run with no delivery', async () =>
  expect(await planRerun(...args({ delivery_id: null }))).toEqual({ ok: false, refusal: 'This run recorded no delivery, so there is no stored event to run again.' }));
it('refuses when the delivery brought several events', async () =>
  expect(await planRerun(...args({}, { eventCount: 3 }))).toEqual({ ok: false, refusal: 'This run came from one of 3 events in one delivery, and the run does not record which, so it cannot be re-run on its own.' }));
it('refuses a paused listener with its stored reason', async () =>
  expect(await planRerun(...args({}, { paused: 'LISTEN_LOOP: a loop of writes' }))).toEqual({ ok: false, refusal: 'Its listener is stopped (LISTEN_LOOP: a loop of writes). A re-run would be held and run nothing: resume the listener first.' }));
it('a run replayed before maps to the delivery it replayed', async () =>
  expect(await planRerun(...args({}, { replayOf: 'd0' }))).toMatchObject({ ok: true, deliveryId: 'd0' }));
it('runs the stored event of a one event delivery', async () =>
  expect(await planRerun(...args({}))).toMatchObject({ ok: true, deliveryId: 'd1', triggerId: 't1', automationId: 'a1', automationName: 'triage' }));
it('a delivery that kept no request falls through to the engine’s own refusal', async () =>
  expect(await planRerun(...args({}, { eventCount: null }))).toMatchObject({ ok: true }));
it('a run the caller cannot trace is not found', async () =>
  expect(await planRerun(...args({}, { owner: undefined }))).toEqual({ ok: false, refusal: 'Run not found.' }));
