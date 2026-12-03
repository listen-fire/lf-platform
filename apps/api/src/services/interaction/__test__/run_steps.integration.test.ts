// The step model over traces from the real engine (real DB, the platform's own
// dispatch): a library call, a condition, two writes, a sleep and its resume, a
// failure inside the library, a park inside a library frame, two parallel arms
// and a walk of 10,000 records.

jest.mock('../../translation_graph/movement/catalog', () => {
  const actual = jest.requireActual('../../translation_graph/movement/catalog');
  return { ...actual, runCatalogSnapshotForTeam: jest.fn() };
});
// A test may lower the run's value limit, to reach it without 4 MB of values.
let mockValueBytes: number | undefined;
jest.mock('platform-constants/step_values', () => {
  const actual = jest.requireActual('platform-constants/step_values');
  return {
    ...actual,
    get STEP_VALUE_BYTES() {
      return mockValueBytes ?? actual.STEP_VALUE_BYTES;
    },
  };
});
jest.mock('../../translation_graph/adapters/resolve', () => {
  const actual = jest.requireActual('../../translation_graph/adapters/resolve');
  return { ...actual, resolveAdapter: jest.fn() };
});

// The harness first: see recording_level.integration.test.ts.
import {
  AUTOMATION,
  LIBRARY,
  SLOW_AND_PARALLEL,
  SLOW_LIBRARY,
  WALK,
  catalogWith,
  eventOf,
  fire,
  seedAutomation,
  seedTeam,
  slackFake,
  wake,
} from '../../step_values/__test__/real_run';
import {
  buildDebugSteps,
  failureStep,
  linesRan,
  scopeAt,
  isLeftOut,
  SOME_WRITES_NOT_SHOWN,
  VALUE_LIMIT_RAN_OUT,
  shortValue,
  writeShown,
  stackAt,
  stepOut,
  stepOver,
  writesUpTo,
  type DebugStep,
} from 'platform-constants/run_steps';
import { cleanupTeam } from '../../../test/harness/cleanup';
import type { TeamId } from '../../../generated/kysely/core/Team';
import { runCatalogSnapshotForTeam } from '../../translation_graph/movement/catalog';
import { resolveAdapter } from '../../translation_graph/adapters/resolve';
import { MANUAL_ADAPTER_TYPE } from '../../translation_graph/adapters/manual';
import { runPage, type RunPage } from '../run_page';

const mockedCatalog = runCatalogSnapshotForTeam as jest.Mock;
const mockedResolve = resolveAdapter as jest.Mock;
const teams: TeamId[] = [];

type Debugger = Extract<RunPage, { kind: 'debugger' }>;

async function recorded(input: {
  keepValues: boolean;
  source: string;
  library?: string;
  text: string;
  messages?: number;
  resume: boolean;
}): Promise<{ page: Debugger; steps: DebugStep[]; sourceOf(file: string): string }> {
  const seeded = await seedTeam({ keepValues: input.keepValues });
  teams.push(seeded.teamId);
  mockedCatalog.mockResolvedValue({
    snapshot: catalogWith(input.library !== undefined ? { helpers: input.library } : {}),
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
  const { triggerId } = await seedAutomation(seeded.teamId, {
    source: input.source,
    name: 'welcome',
    fired: 'go',
    ...(input.library !== undefined ? { library: input.library } : {}),
  });
  const runId = await fire({ teamId: seeded.teamId, triggerId, event: eventOf(input.text, 'listener') });
  if (input.resume) await wake(runId);
  const page = await runPage({ teamId: seeded.teamId, runId, canRead: async () => true });
  if (page?.kind !== 'debugger') throw new Error('expected a recorded run');
  const steps = buildDebugSteps({ trace: page.trace, firedFunction: page.firedFunction });
  const texts = new Map(page.files.map((f) => [f.file, f.text ?? '']));
  return { page, steps, sourceOf: (file) => texts.get(file) ?? '' };
}

const lineOf = (steps: DebugStep[], index: number) => steps[index].place?.line;
const names = (stack: Array<{ name: string }>) => stack.map((frame) => frame.name);

afterEach(async () => {
  mockValueBytes = undefined;
  for (const teamId of teams.splice(0)) await cleanupTeam(teamId);
  jest.clearAllMocks();
});

describe.each([false, true])('the step model, values kept: %s', (keepValues) => {
  it('a run that fails inside a library', async () => {
    const { page, steps, sourceOf } = await recorded({ keepValues, source: AUTOMATION, library: LIBRARY, text: 'Vireo Robotics', resume: true });
    const library = page.files.find((f) => f.path === 'helpers');
    expect(steps[0]).toEqual(expect.objectContaining({ kind: 'start', place: null }));

    // Each step sits on the line its statement starts on.
    for (const step of steps.slice(1)) {
      const place = step.place;
      if (place === null) throw new Error('a placed step');
      const line = sourceOf(place.file).split('\n')[place.line - 1];
      expect(line.slice(0, place.col - 1).trim()).toBe('');
      expect(line.slice(place.col - 1).trim()).not.toBe('');
    }

    // The park is a wait, and no condition reads false on the sleep's line.
    const wait = steps.findIndex((step) => step.kind === 'wait');
    expect(lineOf(steps, wait)).toBe(10);
    expect(steps.some((step) => step.kind === 'condition' && step.place?.line === 10)).toBe(false);

    // It fails on the library's `fail` line, called from the automation's line 12.
    const failed = failureStep(steps);
    if (failed === null) throw new Error('a failure step');
    expect(steps[failed].place).toEqual(expect.objectContaining({ file: library?.file, line: 8 }));
    const stack = stackAt(steps, failed, page.firedFunction);
    expect(stack.map((frame) => [frame.name, frame.line])).toEqual([
      ['check', 8],
      ['go', 12],
    ]);

    // Stepping over the call on line 6 lands back on line 6 with the value, then on line 7.
    const call = steps.findIndex((step) => step.kind === 'call' && step.place?.line === 6);
    const back = stepOver(steps, call);
    expect([lineOf(steps, back), steps[back].sets.map((set) => set.name)]).toEqual([6, ['line']]);
    expect(lineOf(steps, stepOver(steps, back))).toBe(7);
    // Stepping out of the library's first line lands back in `go`.
    expect(steps[stepOut(steps, call + 1)].frame).toBe('');

    // Both writes landed, each named by its record, each in its own segment.
    const writes = writesUpTo(steps, failed);
    expect(writes.map((w) => [w.line, w.outcome, w.record?.target, w.values?.value])).toEqual([
      [8, 'landed', 'slack:message', { channel: '#a', text: 'Welcome Vireo Robotics' }],
      [11, 'landed', 'slack:message', { channel: '#b', text: 'after Vireo Robotics' }],
    ]);

    const scope = scopeAt(steps, failed);
    if (keepValues) {
      // A frame's arguments are in scope from the call that opened it.
      expect(scope.map((s) => [s.name, s.value])).toEqual([['name', expect.objectContaining({ value: 'Vireo Robotics' })]]);
    } else {
      // Below values a call carries no arguments, so only what the frame set is named.
      expect(scope).toEqual([]);
      for (const step of steps) for (const set of step.sets) expect(set.value).toBeNull();
      expect(scopeAt(steps, back)).toEqual([{ name: 'line', value: null, fresh: true }]);
      expect(linesRan(steps, back, page.files[0].file).get(6)?.inline).toBe('line = values not kept');
    }
  });

  it('a park inside a library frame keeps its stack across the resume, and parallel arms step in turn', async () => {
    const { page, steps } = await recorded({ keepValues, source: SLOW_AND_PARALLEL, library: SLOW_LIBRARY, text: 'Acme', resume: true });
    const wait = steps.findIndex((step) => step.kind === 'wait');
    const before = stackAt(steps, wait, page.firedFunction);
    const after = stackAt(steps, wait + 1, page.firedFunction);
    expect(names(before)).toEqual(['slow', 'go']);
    expect(names(after)).toEqual(names(before));
    expect(after.slice(1)).toEqual(before.slice(1));
    expect([lineOf(steps, wait), lineOf(steps, wait + 1)]).toEqual([2, 3]);

    const arms = steps.filter((step) => step.kind === 'write');
    expect(arms.map((step) => [step.place?.line, step.address])).toEqual([
      [8, 's1.b0.s0'],
      [10, 's1.b1.s0'],
    ]);
    for (const arm of arms) expect(names(stackAt(steps, steps.indexOf(arm), page.firedFunction))).toEqual(['go']);
  });
});

it('a walk of 10,000 records: one skipped step, and step over lands past the walk', async () => {
  const { steps } = await recorded({ keepValues: false, source: WALK, text: 'walk', messages: 10_000, resume: false });
  const walk = steps.findIndex((step) => step.kind === 'walk');
  const skipped = steps.filter((step) => step.kind === 'skipped');
  expect(skipped.map((step) => [step.title, step.skipped])).toEqual([['Iterations 21 to 10,000 not recorded', { from: 21, to: 10_000, of: 's0' }]]);
  expect(steps.filter((step) => step.place?.line === 5)).toHaveLength(20);
  const over = stepOver(steps, walk);
  expect([steps[over].kind, lineOf(steps, over)]).toEqual(['write', 7]);
});

/** The shape of a real automation: an in-memory graph filled by `map` over
 *  25 items, then read back by a second `map` whose function names each entry. */
const GRAPH_LINES = [
  'node Item {', //                                                   1
  '  name: <text>', //                                                2
  '}', //                                                             3
  '', //                                                              4
  'function go(run: <manual-[:Invocations]->>) {', //                 5
  '  items = [%ITEMS%]', //                                           6
  '  bag = node { entries: <Item> order by arrival }', //             7
  '  land = (s: <text>) => {', //                                     8
  '    write bag-[:entries]-> { name: s }', //                        9
  '  }', //                                                          10
  '  map(items, land)', //                                           11
  '  map(bag-[:entries]->, (e) => {', //                             12
  '    seen = e.name', //                                            13
  '    return null', //                                              14
  '  })', //                                                         15
  '}', //                                                            16
  '', //                                                             17
  'listen to manual-[:Invocations]-> fire go', //                    18
];
const graphSource = (item: (i: number) => string) =>
  GRAPH_LINES.join('\n').replace('%ITEMS%', Array.from({ length: 25 }, (_, i) => JSON.stringify(item(i))).join(', '));

/** Nothing in the run reads as "values not kept" or as a limit that ran out. */
function valueWords(steps: DebugStep[]): string[] {
  return steps.flatMap((step) => step.sets.map((set) => shortValue(set.value)));
}

describe('a graph the run builds, recorded at values', () => {
  it('shows what the graph holds, says its writes are written, and records the function parameter', async () => {
    const { steps } = await recorded({ keepValues: true, source: graphSource((i) => `item ${i}`), text: 'graph', resume: false });

    // The 20 writes the trace followed went into the run's own graph, so none reads as "not landed".
    const writes = writesUpTo(steps, steps.length - 1);
    expect(writes).toHaveLength(20);
    for (const write of writes) {
      expect(write.into).toEqual({ name: 'bag', path: ['entries'] });
      expect(writeShown(write.outcome, write.into)).toBe('written');
    }

    // The graph in Scope after the first map holds the 20 entries recorded, and says which iterations it lacks.
    const afterFill = steps.findIndex((step) => step.place?.line === 12);
    const bag = scopeAt(steps, afterFill).find((entry) => entry.name === 'bag');
    if (bag === undefined || bag.value === null || isLeftOut(bag.value)) throw new Error('bag in scope with a value');
    expect(bag.value.value).toEqual({ entries: Array.from({ length: 20 }, (_, i) => ({ name: `item ${i}` })) });
    expect(bag.note).toBe(`${SOME_WRITES_NOT_SHOWN} (iterations 21 to 25 not recorded)`);

    // The second map's parameter `e` has a value on each pass the trace recorded.
    const passes = steps.filter((step) => step.sets.some((set) => set.name === 'e'));
    expect(passes).toHaveLength(20);
    for (const pass of passes) {
      const e = pass.sets.find((set) => set.name === 'e')?.value ?? null;
      if (e === null || isLeftOut(e)) throw new Error('e has a recorded value');
      expect(e.value).toEqual({ name: expect.stringMatching(/^item \d+$/) });
    }

    // Nothing in the run says values were not kept.
    expect(valueWords(steps)).not.toContain('values not kept');
  });

  it('says the run\'s value limit ran out, not "values not kept", when the limit refuses a value', async () => {
    mockValueBytes = 600;
    const { steps } = await recorded({ keepValues: true, source: graphSource((i) => `item ${i} ${'x'.repeat(400)}`), text: 'graph', resume: false });
    const left = steps.flatMap((step) => step.sets.filter((set) => set.value !== null && isLeftOut(set.value)));
    expect(left.length).toBeGreaterThan(0);
    const words = valueWords(steps);
    expect(words).toContain(VALUE_LIMIT_RAN_OUT);
    expect(words).not.toContain('values not kept');
  });
});
