// A run records its steps at one level from start to end (real DB, real
// engine). The level is chosen when the run starts: a listener's run follows
// the team's step-values setting, and a run an author starts to test keeps its
// values whatever the setting says. Every resume reads the level back off the
// run's row, never off the setting, so a team that turns values on while a run
// is parked does not change what that run records.

jest.mock('../../translation_graph/movement/catalog', () => {
  const actual = jest.requireActual('../../translation_graph/movement/catalog');
  return { ...actual, runCatalogSnapshotForTeam: jest.fn() };
});
jest.mock('../../translation_graph/adapters/resolve', () => {
  const actual = jest.requireActual('../../translation_graph/adapters/resolve');
  return { ...actual, resolveAdapter: jest.fn() };
});

// The harness (which reaches the dispatch, and through it the firing) loads
// before the mocked catalog is imported here: the catalog's real module
// reaches the firing again, and a firing loaded inside the mock's own factory
// would bind a second, empty mock.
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
} from '../../step_values/__test__/real_run';
import { cleanupTeam } from '../../../test/harness/cleanup';
import type { TeamId } from '../../../generated/kysely/core/Team';
import { runCatalogSnapshotForTeam } from '../../translation_graph/movement/catalog';
import { resolveAdapter } from '../../translation_graph/adapters/resolve';
import { MANUAL_ADAPTER_TYPE } from '../../translation_graph/adapters/manual';
import { writeStepValues } from '../../step_values/setting';

const mockedCatalog = runCatalogSnapshotForTeam as jest.Mock;
const mockedResolve = resolveAdapter as jest.Mock;

let teamId: TeamId;

async function setUp(keepValues: boolean) {
  const seeded = await seedTeam({ keepValues });
  teamId = seeded.teamId;
  const catalogValue = {
    snapshot: catalogWith({ helpers: LIBRARY }),
    credentialIds: { acme_slack: seeded.credentialId },
    notes: [],
  };
  mockedCatalog.mockResolvedValue(catalogValue);
  const slack = slackFake();
  const actualResolve = jest.requireActual('../../translation_graph/adapters/resolve').resolveAdapter;
  mockedResolve.mockImplementation(async (input: { adapterType: string }) => {
    if (input.adapterType === 'slack') return slack.adapter;
    if (input.adapterType === MANUAL_ADAPTER_TYPE) return actualResolve(input);
    throw new Error(`test: no fake for '${input.adapterType}'`);
  });
  return seedAutomation(teamId, { source: AUTOMATION, name: 'welcome', fired: 'go', library: LIBRARY });
}

const levelsOf = (steps: unknown) =>
  segmentTraces(steps).map((trace) => {
    const first = trace[0] as { kind?: string; level?: string } | undefined;
    return first?.kind === 'recording' ? first.level : 'no recording';
  });

afterEach(async () => {
  await cleanupTeam(teamId);
  jest.clearAllMocks();
});

describe("a run's recording level", () => {
  it("a listener's run on a team that keeps no values records places, and its resume keeps places after the team turns values on", async () => {
    const { triggerId } = await setUp(false);
    const runId = await fire({ teamId, triggerId, event: eventOf('Acme', 'listener') });

    const parked = await runRow(runId);
    expect(parked).toMatchObject({ status: 'parked', trace_level: 'places', recording_reason: 'team_setting' });
    const [first] = segmentTraces(parked.steps);
    expect(first?.[0]).toMatchObject({ kind: 'recording', level: 'places' });
    expect(first).toContainEqual(expect.objectContaining({ kind: 'parked' }));

    await writeStepValues(teamId, { keep: true, days: 30, changedBy: null });
    await wake(runId);

    const settled = await runRow(runId);
    expect(settled.trace_level).toBe('places');
    expect(levelsOf(settled.steps)).toEqual(['places', 'places']);
  });

  it('a listener\'s run on a team that keeps values records values in every segment', async () => {
    const { triggerId } = await setUp(true);
    const runId = await fire({ teamId, triggerId, event: eventOf('Acme', 'listener') });
    await wake(runId);

    const settled = await runRow(runId);
    expect(settled).toMatchObject({ trace_level: 'values', recording_reason: 'team_setting' });
    expect(levelsOf(settled.steps)).toEqual(['values', 'values']);
  });

  it('a press of Run now on a team that keeps no values records values: an author is testing', async () => {
    const { triggerId } = await setUp(false);
    const runId = await fire({ teamId, triggerId, event: eventOf('Acme', 'pressed') });
    await wake(runId);

    const settled = await runRow(runId);
    expect(settled).toMatchObject({ trace_level: 'values', recording_reason: 'author_test' });
    expect(levelsOf(settled.steps)).toEqual(['values', 'values']);
  });
});
