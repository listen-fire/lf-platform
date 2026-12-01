// What a step saw is stored apart from the run's trace, and only when the run
// keeps values (real DB, real engine). The event's text is a sentinel that the
// run assigns, passes to a library and writes; with values off it reaches no
// trace and no values row. The written records and the incoming event are kept
// either way (Henry, 2026-12-01: the run page shows them), so this checks the
// trace and the values table, not the write records.

jest.mock('../../translation_graph/movement/catalog', () => {
  const actual = jest.requireActual('../../translation_graph/movement/catalog');
  return { ...actual, runCatalogSnapshotForTeam: jest.fn() };
});
jest.mock('../../translation_graph/adapters/resolve', () => {
  const actual = jest.requireActual('../../translation_graph/adapters/resolve');
  return { ...actual, resolveAdapter: jest.fn() };
});

// The harness first: see recording_level.integration.test.ts.
import {
  AUTOMATION,
  LIBRARY,
  catalogWith,
  eventOf,
  fire,
  runRow,
  seedAutomation,
  seedTeam,
  segmentTraces,
  slackFake,
  wake,
} from './real_run';
import { cleanupTeam } from '../../../test/harness/cleanup';
import type { TeamId } from '../../../generated/kysely/core/Team';
import { getAutomationsQb } from '../../../lib/kysely';
import { runCatalogSnapshotForTeam } from '../../translation_graph/movement/catalog';
import { resolveAdapter } from '../../translation_graph/adapters/resolve';
import { MANUAL_ADAPTER_TYPE } from '../../translation_graph/adapters/manual';
import { TriggerRunRecorder } from '../../translation_graph/runs/trigger_run';
import { inspectMovementRun } from '../../translation_graph/movement/run_now';
import { traceOfRun } from '../trace_of_run';

const mockedCatalog = runCatalogSnapshotForTeam as jest.Mock;
const mockedResolve = resolveAdapter as jest.Mock;

let teamId: TeamId;

async function setUp(keepValues: boolean) {
  const seeded = await seedTeam({ keepValues });
  teamId = seeded.teamId;
  mockedCatalog.mockResolvedValue({
    snapshot: catalogWith({ helpers: LIBRARY }),
    credentialIds: { acme_slack: seeded.credentialId },
    notes: [],
  });
  const slack = slackFake();
  const actualResolve = jest.requireActual('../../translation_graph/adapters/resolve').resolveAdapter;
  mockedResolve.mockImplementation(async (input: { adapterType: string }) => {
    if (input.adapterType === 'slack') return slack.adapter;
    if (input.adapterType === MANUAL_ADAPTER_TYPE) return actualResolve(input);
    throw new Error(`test: no fake for '${input.adapterType}'`);
  });
  return seedAutomation(teamId, { source: AUTOMATION, name: 'welcome', fired: 'go', library: LIBRARY });
}

async function valuesRows(runId: string) {
  return getAutomationsQb(['run_step_values'])
    .selectFrom('run_step_values')
    .where('run_id', '=', runId as never)
    .select(['values_key', 'values'])
    .execute();
}

/** A listener's run of the welcome automation, parked and then woken to its end. */
async function runToEnd(triggerId: string): Promise<string> {
  const runId = await fire({ teamId, triggerId: triggerId as never, event: eventOf('ZQX-EVENT', 'listener') });
  await wake(runId);
  return runId;
}

afterEach(async () => {
  await cleanupTeam(teamId);
  jest.clearAllMocks();
});

describe('step values are stored apart from the trace', () => {
  it('values off: no sentinel in the stored trace, and no values row', async () => {
    const { triggerId } = await setUp(false);
    const runId = await runToEnd(triggerId);
    const row = await runRow(runId);
    expect(row.trace_level).toBe('places');
    const traces = segmentTraces(row.steps);
    expect(traces).toHaveLength(2);
    expect(JSON.stringify(traces)).not.toContain('ZQX-');
    expect(await valuesRows(runId)).toEqual([]);
    const { segments } = await traceOfRun({ teamId, runId });
    expect(segments.map((segment) => segment.valuesKept)).toEqual([false, false]);
    expect(JSON.stringify(segments.map((segment) => segment.entries))).not.toContain('ZQX-');
  });

  it('values on: the stored trace holds none of it, the values rows hold it, and traceOfRun joins it back', async () => {
    const { triggerId } = await setUp(true);
    const runId = await runToEnd(triggerId);
    const row = await runRow(runId);
    expect(row.trace_level).toBe('values');
    expect(JSON.stringify(segmentTraces(row.steps))).not.toContain('ZQX-');
    const rows = await valuesRows(runId);
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).toContain('ZQX-EVENT');

    const { segments } = await traceOfRun({ teamId, runId });
    expect(segments.map((segment) => segment.valuesKept)).toEqual([true, true]);
    const joined = segments.flatMap((segment) => segment.entries);
    expect(joined).toContainEqual(
      expect.objectContaining({ kind: 'assign', name: 'line', value: expect.objectContaining({ value: 'Welcome ZQX-EVENT' }) }),
    );
    expect(joined).toContainEqual(
      expect.objectContaining({ kind: 'write', outcome: 'landed', values: expect.objectContaining({ value: expect.objectContaining({ text: 'after ZQX-EVENT' }) }) }),
    );
    // Each segment's places line up with its own values.
    for (const segment of segments) expect(segment.entries.length).toBe(segmentTraces(row.steps)[segments.indexOf(segment)].length);
  });

  it('inspectRun keeps the trace it always had: no debugger kinds, no address or place', async () => {
    const { triggerId } = await setUp(true);
    const runId = await runToEnd(triggerId);
    const inspected = await inspectMovementRun({ teamId, runId });
    if ('error' in inspected) throw new Error(inspected.error);
    const kinds = new Set(inspected.trace.map((entry) => (entry as { kind: string }).kind));
    for (const kind of ['recording', 'statement', 'assign', 'call', 'return', 'write', 'failure', 'parked']) {
      expect(kinds.has(kind)).toBe(false);
    }
    expect(JSON.stringify(inspected.trace)).not.toMatch(/"address"|"place"/);
  });
});

describe("a carried version's trace, which its engine never stripped", () => {
  const extraction = {
    kind: 'extraction' as const,
    inputChars: 40,
    emissions: { Person: 1 },
    entities: { Person: [{ fields: { name: 'ZQX-AI' } }] },
  };

  async function recordCarried(level: 'none' | 'values'): Promise<string> {
    const seeded = await seedTeam({ keepValues: level === 'values' });
    teamId = seeded.teamId;
    const recorder = new TriggerRunRecorder({
      teamId,
      triggerId: 'trigger:carried',
      triggerType: 'webhook',
      triggerEvent: eventOf('ZQX-EVENT', 'listener'),
    });
    await recorder.fixRecording({ level, reason: 'team_setting' });
    recorder.recordMovementStep({
      movementId: 'carried',
      movementName: 'go',
      result: { movementName: 'go', writes: [], extractionSites: {}, trace: [extraction] },
    });
    await recorder.finish();
    return recorder.triggerRunId;
  }

  it('at none, stores no extracted entities anywhere', async () => {
    const runId = await recordCarried('none');
    const row = await runRow(runId);
    expect(JSON.stringify(row.steps)).not.toContain('ZQX-AI');
    expect(await valuesRows(runId)).toEqual([]);
    const inspected = await inspectMovementRun({ teamId, runId });
    if ('error' in inspected) throw new Error(inspected.error);
    expect(inspected.trace).toEqual([{ kind: 'extraction', inputChars: 40, emissions: { Person: 1 } }]);
  });

  it('at values, keeps them apart, and inspectRun shows them', async () => {
    const runId = await recordCarried('values');
    const row = await runRow(runId);
    expect(JSON.stringify(row.steps)).not.toContain('ZQX-AI');
    expect(JSON.stringify(await valuesRows(runId))).toContain('ZQX-AI');
    const inspected = await inspectMovementRun({ teamId, runId });
    if ('error' in inspected) throw new Error(inspected.error);
    expect(inspected.trace).toEqual([extraction]);
  });
});
