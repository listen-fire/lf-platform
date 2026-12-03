// A run's page, from real runs on the real engine and a real DB: the debugger
// for a recorded run, the summary for one recorded before step recording, the
// files by the hash the trace names them with, and what a values-off run shows.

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
  ECHO,
  LIBRARY,
  WALK,
  catalogWith,
  eventOf,
  fire,
  runRow,
  seedAutomation,
  seedTeam,
  slackFake,
  wake,
} from '../../step_values/__test__/real_run';
import { cleanupTeam } from '../../../test/harness/cleanup';
import type { TeamId } from '../../../generated/kysely/core/Team';
import { getAutomationsQb } from '../../../lib/kysely';
import { runCatalogSnapshotForTeam } from '../../translation_graph/movement/catalog';
import { resolveAdapter } from '../../translation_graph/adapters/resolve';
import { MANUAL_ADAPTER_TYPE } from '../../translation_graph/adapters/manual';
import { TriggerRunRecorder } from '../../translation_graph/runs/trigger_run';
import { isTextOf } from '../../step_values/file_texts';
import { landedWritesOnlyFill, runPage, type RunPage } from '../run_page';

const mockedCatalog = runCatalogSnapshotForTeam as jest.Mock;
const mockedResolve = resolveAdapter as jest.Mock;

let teamId: TeamId;
const readsAll = async () => true;

async function setUp(input: { keepValues: boolean; source?: string; messages?: number }) {
  const seeded = await seedTeam({ keepValues: input.keepValues });
  teamId = seeded.teamId;
  mockedCatalog.mockResolvedValue({
    snapshot: catalogWith({ helpers: LIBRARY }),
    credentialIds: { acme_slack: seeded.credentialId },
    notes: [],
  });
  const slack = slackFake({ messages: input.messages ?? 0 });
  const actualResolve = jest.requireActual('../../translation_graph/adapters/resolve').resolveAdapter;
  mockedResolve.mockImplementation(async (adapterInput: { adapterType: string }) => {
    if (adapterInput.adapterType === 'slack') return slack.adapter;
    if (adapterInput.adapterType === MANUAL_ADAPTER_TYPE) return actualResolve(adapterInput);
    throw new Error(`test: no fake for '${adapterInput.adapterType}'`);
  });
  return seedAutomation(teamId, {
    source: input.source ?? AUTOMATION,
    name: 'welcome',
    fired: 'go',
    ...(input.source === undefined ? { library: LIBRARY } : {}),
  });
}

async function welcomeRun(input: { keepValues: boolean; text: string }) {
  const seeded = await setUp({ keepValues: input.keepValues });
  const runId = await fire({ teamId, triggerId: seeded.triggerId, event: eventOf(input.text, 'listener') });
  await wake(runId);
  return { ...seeded, runId };
}

async function debuggerPage(runId: string, canRead: (automationId: string) => Promise<boolean> = readsAll): Promise<Extract<RunPage, { kind: 'debugger' }>> {
  const page = await runPage({ teamId, runId, canRead });
  if (page?.kind !== 'debugger') throw new Error(`expected a debugger page, got ${page?.kind}`);
  return page;
}

type Entry = Record<string, unknown>;
const entries = (page: { trace: unknown[] }) => page.trace as Entry[];

afterEach(async () => {
  await cleanupTeam(teamId);
  jest.clearAllMocks();
});

describe('runPage', () => {
  it('values off: the event and the written records show, and nothing else from the event', async () => {
    const { runId } = await welcomeRun({ keepValues: false, text: 'ZQX-EVENT' });
    const page = await debuggerPage(runId);
    expect(page.values).toBe('off');
    expect(page.event).toEqual(expect.objectContaining({ text: 'ZQX-EVENT' }));
    const writes = entries(page).filter((entry) => entry.kind === 'write');
    expect(writes.map((entry) => (entry.record as { values: unknown }).values)).toEqual([
      { channel: '#a', text: 'Welcome ZQX-EVENT' },
      { channel: '#b', text: 'after ZQX-EVENT' },
    ]);
    // Everything but the event and the write records holds no sentinel.
    const rest = { ...page, event: null, trace: entries(page).map(({ record: _record, ...entry }) => entry) };
    expect(JSON.stringify(rest)).not.toContain('ZQX-');
  });

  it('values on: the values are joined back', async () => {
    const { runId } = await welcomeRun({ keepValues: true, text: 'ZQX-EVENT' });
    const page = await debuggerPage(runId);
    expect(page.values).toBe('kept');
    expect(entries(page)).toContainEqual(
      expect.objectContaining({ kind: 'assign', name: 'line', value: expect.objectContaining({ value: 'Welcome ZQX-EVENT' }) }),
    );
  });

  it('values deleted by the sweep read as deleted, after 7 days for a run that succeeded, else the team\'s days', async () => {
    const { runId } = await welcomeRun({ keepValues: true, text: 'Acme' });
    await getAutomationsQb(['run_step_values']).deleteFrom('run_step_values').where('run_id', '=', runId as never).execute();
    const page = await debuggerPage(runId);
    expect(page.run.outcome).toBe('succeeded');
    expect(page.values).toBe('deleted');
    expect(page.valuesDays).toBe(7);
    await getAutomationsQb(['trigger_run']).updateTable('trigger_run').set({ status: 'failed' }).where('id', '=', runId as never).execute();
    expect((await debuggerPage(runId)).valuesDays).toBe(30);
  });

  it('every place names a file whose text hashes to it, and the files are the automation and its library', async () => {
    const { runId } = await welcomeRun({ keepValues: false, text: 'Acme' });
    const page = await debuggerPage(runId);
    expect(page.files.map((f) => [f.name, f.path, f.withheld])).toEqual([
      ['welcome', null, null],
      ['helpers', 'helpers', null],
    ]);
    for (const f of page.files) expect(f.text !== null && isTextOf(f.file, f.text)).toBe(true);
    const byFile = new Map(page.files.map((f) => [f.file, f]));
    for (const entry of entries(page)) {
      const place = entry.place as { file: string } | undefined;
      if (place !== undefined) expect(byFile.has(place.file)).toBe(true);
    }
  });

  it('a library its viewer may not read is withheld, and the query still answers', async () => {
    const { runId, libraryId } = await welcomeRun({ keepValues: false, text: 'Acme' });
    const page = await debuggerPage(runId, async (automationId) => automationId !== libraryId);
    const library = page.files.find((f) => f.path === 'helpers');
    expect(library).toEqual(expect.objectContaining({ text: null, withheld: 'no_access' }));
    expect(entries(page).some((entry) => (entry.place as { file: string } | undefined)?.file === library?.file)).toBe(true);
  });

  it("a library whose automation is deleted: its text is not kept, and the query still answers", async () => {
    const { runId, libraryId } = await welcomeRun({ keepValues: false, text: 'Acme' });
    await getAutomationsQb(['movement']).deleteFrom('movement').where('id', '=', libraryId as never).execute();
    const page = await debuggerPage(runId);
    expect(page.files.find((f) => f.path === 'helpers')).toEqual(expect.objectContaining({ text: null, withheld: 'missing' }));
  });

  it('a walk over 10,000 records sends its recorded iterations only, and one count of them all', async () => {
    const { triggerId } = await setUp({ keepValues: true, source: WALK, messages: 10_000 });
    const runId = await fire({ teamId, triggerId, event: eventOf('walk', 'listener') });
    const page = await debuggerPage(runId);
    expect(page.trace.length).toBeLessThan(400);
    const blocks = entries(page).filter((entry) => entry.kind === 'block');
    expect(blocks).toEqual([expect.objectContaining({ positions: 10_000, recorded: 20 })]);
  });

  it('a run from before step recording answers as a summary', async () => {
    const { triggerId } = await setUp({ keepValues: false });
    const recorder = new TriggerRunRecorder({
      teamId,
      triggerId,
      triggerType: 'webhook',
      triggerEvent: eventOf('Acme', 'listener'),
    });
    recorder.recordMovementStep({
      movementId: 'old',
      movementName: 'go',
      result: { movementName: 'go', writes: [], extractionSites: {}, trace: [{ kind: 'gate', outcome: false }] },
    });
    await recorder.finish();
    const page = await runPage({ teamId, runId: recorder.triggerRunId, canRead: readsAll });
    expect(page).toEqual(
      expect.objectContaining({ kind: 'summary', trace: [{ kind: 'gate', outcome: false }], event: expect.objectContaining({ text: 'Acme' }) }),
    );
  });

  it('two writes on one line, in a loop, each name their own record, and they only fill', async () => {
    const { triggerId } = await setUp({ keepValues: false, source: ECHO, messages: 2 });
    const runId = await fire({ teamId, triggerId, event: eventOf('echo', 'listener') });
    const page = await debuggerPage(runId);
    const writes = entries(page).filter((entry) => entry.kind === 'write');
    expect(writes.map((entry) => [(entry.place as { line: number }).line, entry.writeIndex, (entry.record as { externalId: string }).externalId])).toEqual([
      [5, 0, 'msg-1'],
      [5, 1, 'msg-2'],
    ]);
    expect(landedWritesOnlyFill((await runRow(runId)).steps)).toBe(true);
  });

  it('a run that parks between two writes: each is index 0 of its own segment, joined to its own record', async () => {
    const { runId } = await welcomeRun({ keepValues: false, text: 'Acme' });
    const page = await debuggerPage(runId);
    const writes = entries(page).filter((entry) => entry.kind === 'write');
    expect(writes.map((entry) => [entry.writeIndex, (entry.record as { externalId: string; values: { channel: string } }).values.channel])).toEqual([
      [0, '#a'],
      [0, '#b'],
    ]);
    expect(writes.map((entry) => (entry.record as { externalId: string }).externalId)).toEqual(['msg-1', 'msg-2']);
    // Plain writes set their fields whatever was there.
    expect(landedWritesOnlyFill((await runRow(runId)).steps)).toBe(false);
  });

  it('a run on another team is not found', async () => {
    const { runId } = await welcomeRun({ keepValues: false, text: 'Acme' });
    const other = await seedTeam({ keepValues: false });
    try {
      expect(await runPage({ teamId: other.teamId, runId, canRead: readsAll })).toBeNull();
    } finally {
      await cleanupTeam(other.teamId);
    }
  });
});
