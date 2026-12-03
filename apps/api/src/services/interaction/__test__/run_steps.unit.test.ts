// The step model's edge cases, on hand-written traces. The real engine's
// traces are in run_steps.integration.test.ts.

import {
  buildDebugSteps,
  failureStep,
  framesOf,
  linesRan,
  scopeAt,
  shortValue,
  stackAt,
  stepOut,
  stepOver,
  valuesLeftOut,
  VALUE_LIMIT_RAN_OUT,
  writesUpTo,
} from 'platform-constants/run_steps';

const at = (line: number, file = 'sha256:root') => ({ file, line, col: 3 });
const statement = (address: string, line: number, file?: string) => ({ kind: 'statement', address, place: at(line, file) });

describe('buildDebugSteps', () => {
  it('a trace with nothing placed is the start alone', () => {
    const steps = buildDebugSteps({ trace: [{ kind: 'recording', files: [] }, { kind: 'gate', outcome: true }], firedFunction: 'go' });
    expect(steps.map((step) => [step.kind, step.title])).toEqual([['start', 'go starts']]);
    expect(failureStep(steps)).toBeNull();
  });

  it('ignores what is not an entry, and never draws an unplaced one', () => {
    const steps = buildDebugSteps({ trace: [null, 'x', statement('s0', 2), { kind: 'assign', name: 'a', address: 's0' }], firedFunction: 'go' });
    expect(steps.map((step) => step.kind)).toEqual(['start', 'statement']);
  });

  it('frames nest by each call body in the address', () => {
    expect(framesOf('s0.c0.s1.b0.s0.c1.s0')).toEqual(['', 's0.c0', 's0.c0.s1.b0.s0.c1']);
    expect(framesOf('s3.i4.s0')).toEqual(['']);
  });

  it('names nested frames from their calls, and steps out one frame at a time', () => {
    const trace = [
      statement('s0', 2),
      { kind: 'call', callee: 'outer', frame: 's0.c0', address: 's0', place: at(2) },
      statement('s0.c0.s0', 5, 'sha256:lib'),
      { kind: 'call', callee: 'inner', frame: 's0.c0.s0.c0', address: 's0.c0.s0', place: at(5, 'sha256:lib') },
      statement('s0.c0.s0.c0.s0', 9, 'sha256:lib'),
      { kind: 'failure', code: 'MOVENG_ERROR', address: 's0.c0.s0.c0.s0', place: at(9, 'sha256:lib') },
    ];
    const steps = buildDebugSteps({ trace, firedFunction: 'go' });
    const failed = failureStep(steps);
    expect(failed).toBe(3);
    expect(stackAt(steps, 3, 'go').map((frame) => [frame.name, frame.line])).toEqual([
      ['inner', 9],
      ['outer', 5],
      ['go', 2],
    ]);
    // Nothing shallower follows: stepping out or over ends on the last step.
    expect(stepOut(steps, 3)).toBe(3);
    expect(stepOver(steps, 1)).toBe(3);
  });

  it("a frame's scope holds its call's arguments, then what it set; fresh marks the current step", () => {
    const trace = [
      statement('s0', 2),
      { kind: 'call', callee: 'f', frame: 's0.c0', args: { who: { value: 'Ada' } }, address: 's0', place: at(2) },
      statement('s0.c0.s0', 5),
      { kind: 'assign', name: 'x', value: { value: 1 }, address: 's0.c0.s0', place: at(5) },
      statement('s0.c0.s1', 6),
      { kind: 'assign', name: 'x', value: { value: 2 }, address: 's0.c0.s1', place: at(6) },
    ];
    const steps = buildDebugSteps({ trace, firedFunction: 'go' });
    expect(scopeAt(steps, 3)).toEqual([
      { name: 'who', value: { value: 'Ada' }, fresh: false },
      { name: 'x', value: { value: 2 }, fresh: true },
    ]);
  });

  it('a later step on a line replaces its inline text', () => {
    const trace = [
      statement('s0.i0.s0', 4),
      { kind: 'assign', name: 't', value: { value: 'a' }, address: 's0.i0.s0', place: at(4) },
      statement('s0.i1.s0', 4),
      { kind: 'assign', name: 't', value: { value: 'b' }, address: 's0.i1.s0', place: at(4) },
    ];
    const steps = buildDebugSteps({ trace, firedFunction: 'go' });
    expect(linesRan(steps, 1, 'sha256:root').get(4)).toEqual({ step: 1, inline: 't = "a"' });
    expect(linesRan(steps, 2, 'sha256:root').get(4)).toEqual({ step: 2, inline: 't = "b"' });
  });
});

// Traces as listen-fire 0.16.3 records them at `values` (docs/contracts/run-trace.md):
// the fired function's `call` has frame '' and neither address nor place, and a
// walk's head binds its names as `assign` entries at each iteration's address.
describe('a 0.16.3 trace', () => {
  const fired = { kind: 'call', callee: 'go', frame: '', args: { event: { value: { Subject: 'Hi' } } } };
  const trace = [
    { kind: 'recording', files: [] },
    fired,
    statement('s0', 2),
    { kind: 'assign', name: 'n', value: { value: 2 }, address: 's0', place: at(2) },
    statement('s1', 3),
    { kind: 'block', positions: 2, recorded: 2, address: 's1', place: at(3) },
    { kind: 'assign', name: 'm', value: { value: { Id: 'a' } }, address: 's1.i0', place: at(3) },
    statement('s1.i0.s0', 4),
    { kind: 'assign', name: 'x', value: { value: 'one' }, address: 's1.i0.s0', place: at(4) },
    { kind: 'assign', name: 'm', value: { value: { Id: 'b' } }, address: 's1.i1', place: at(3) },
    statement('s1.i1.s0', 4),
    { kind: 'write', outcome: 'landed', address: 's1.i1.s0', place: at(4) },
    statement('s2', 6),
  ];
  const steps = buildDebugSteps({ trace, firedFunction: 'go' });
  const stepAt = (address: string) => steps.findIndex((step) => step.address === address && step.kind !== 'start');
  const names = (index: number) => scopeAt(steps, index).map((entry) => entry.name);

  it('the fired function is in scope with its argument from the first step', () => {
    expect(scopeAt(steps, 0)).toEqual([{ name: 'event', value: { value: { Subject: 'Hi' } }, fresh: false }]);
    expect(names(stepAt('s2'))).toEqual(['event', 'n', 'x']);
  });

  it('a name a walk binds is in scope only inside its own iteration', () => {
    const inFirst = stepAt('s1.i0.s0');
    expect(scopeAt(steps, inFirst).find((entry) => entry.name === 'm')?.value).toEqual({ value: { Id: 'a' } });
    const inSecond = stepAt('s1.i1.s0');
    expect(scopeAt(steps, inSecond).find((entry) => entry.name === 'm')?.value).toEqual({ value: { Id: 'b' } });
    expect(names(stepAt('s2'))).not.toContain('m');
  });

  it('the binding step itself shows the name, fresh', () => {
    expect(scopeAt(steps, stepAt('s1.i0')).find((entry) => entry.name === 'm')?.fresh).toBe(true);
  });

  it('the fired call does not disturb stepping, the stack or the writes', () => {
    expect(steps.map((step) => step.kind)).toEqual(['start', 'value', 'walk', 'value', 'value', 'value', 'write', 'statement']);
    expect(steps).toHaveLength(8);
    expect(stepOver(steps, 0)).toBe(1);
    expect(stepOut(steps, 3)).toBe(steps.length - 1);
    expect(stackAt(steps, 0, 'go')).toEqual([]);
    expect(stackAt(steps, 4, 'go').map((frame) => [frame.name, frame.line])).toEqual([['go', 4]]);
    expect(writesUpTo(steps, steps.length - 1).map((write) => [write.step, write.line])).toEqual([[6, 4]]);
    expect(writesUpTo(steps, 5)).toEqual([]);
  });

  it('a resumed segment that repeats neither entry still sees the walk binding and the arguments', () => {
    const resumed = [...trace.slice(0, 11), { kind: 'recording', files: [] }, ...trace.slice(11)];
    const joined = buildDebugSteps({ trace: resumed, firedFunction: 'go' });
    const index = joined.findIndex((step) => step.address === 's1.i1.s0');
    expect(scopeAt(joined, index).map((entry) => entry.name)).toEqual(['event', 'n', 'x', 'm']);
  });

  it('a trace recorded before 0.16.3 shows what it showed', () => {
    const old = buildDebugSteps({
      trace: [statement('s0', 2), { kind: 'assign', name: 'a', value: { value: 1 }, address: 's0', place: at(2) }, statement('s1.i0.s0', 4), { kind: 'assign', name: 'b', value: { value: 2 }, address: 's1.i0.s0', place: at(4) }],
      firedFunction: 'go',
    });
    expect(scopeAt(old, 0)).toEqual([]);
    expect(scopeAt(old, 2).map((entry) => entry.name)).toEqual(['a', 'b']);
  });
});

// The engine admits each entry's values whole or not at all, in trace order:
// a refused entry keeps its place, and the segment ends saying how many it
// refused. A smaller value after a refusal can still fit.
describe("a run whose value limit ran out", () => {
  const segment = (level: 'values' | 'places', leftOut: number | null) => [
    { kind: 'recording', level, files: [] },
    statement('s0', 2),
    { kind: 'assign', name: 'big', address: 's0', place: at(2) },
    statement('s1', 3),
    { kind: 'assign', name: 'n', value: { value: 3 }, address: 's1', place: at(3) },
    statement('s2', 4),
    { kind: 'assign', name: 'other', address: 's2', place: at(4) },
    ...(leftOut === null ? [] : [{ kind: 'values_left_out', steps: leftOut }]),
  ];
  const valueOf = (trace: unknown[], name: string) => {
    const steps = buildDebugSteps({ trace, firedFunction: 'go' });
    return scopeAt(steps, steps.length - 1).find((entry) => entry.name === name)?.value;
  };

  it('says the limit ran out where an assign kept its place and not its value', () => {
    const trace = segment('values', 3);
    expect(valueOf(trace, 'big')).toEqual({ leftOut: 'value_limit' });
    expect(valueOf(trace, 'other')).toEqual({ leftOut: 'value_limit' });
    expect(valueOf(trace, 'n')).toEqual({ value: 3 });
    const steps = buildDebugSteps({ trace, firedFunction: 'go' });
    expect(linesRan(steps, steps.length - 1, 'sha256:root').get(2)?.inline).toBe(`big = ${VALUE_LIMIT_RAN_OUT}`);
    expect(VALUE_LIMIT_RAN_OUT).toBe("the run's value limit ran out before this step");
  });

  it('says values were not kept where nothing says the limit ran out', () => {
    // No values_left_out: the run page drops it from a segment whose values were deleted.
    expect(valueOf(segment('values', null), 'big')).toBeNull();
    expect(valueOf(segment('places', null), 'big')).toBeNull();
  });

  it("blames each segment's own limit, not a later segment's", () => {
    const trace = [...segment('values', null), ...segment('values', 1).map((entry) => ('address' in entry ? { ...entry, address: `${entry.address}x` } : entry))];
    const steps = buildDebugSteps({ trace, firedFunction: 'go' });
    const first = steps.findIndex((step) => step.address === 's0');
    const second = steps.findIndex((step) => step.address === 's0x');
    expect(steps[first].sets[0].value).toBeNull();
    expect(steps[second].sets[0].value).toEqual({ leftOut: 'value_limit' });
  });

  it('counts the steps left out across segments', () => {
    expect(valuesLeftOut([...segment('values', 2), ...segment('values', 3)])).toBe(5);
    expect(valuesLeftOut(segment('values', null))).toBe(0);
  });
});

describe('shortValue', () => {
  it('says what is missing, unrecorded or long', () => {
    expect(shortValue(null)).toBe('values not kept');
    expect(shortValue({ leftOut: 'value_limit' })).toBe(VALUE_LIMIT_RAN_OUT);
    expect(shortValue({ value: null, unrecorded: 'a function' })).toBe('a function');
    expect(shortValue({ value: 'x'.repeat(100) })).toHaveLength(48);
    expect(shortValue({ value: { a: 1 } })).toBe('{"a":1}');
  });
});

// Traces as listen-fire 0.16.4 records a graph the run builds
// (docs/contracts/run-trace.md): a write into it names it (`into`), and the
// run page joins each write to its stored record, whose action says whether it
// made a landing. Shapes taken from `listen-fire run --record values`.
describe('a graph the run built', () => {
  const local = (action: string, values: Record<string, unknown>) => ({ target: 'local:entries', action, externalId: null, committed: false, values });
  const write = (address: string, line: number, into: { name: string; path: string[] }, values: Record<string, unknown>, action = 'create') => ({
    kind: 'write',
    outcome: 'not_landed',
    writeIndex: 0,
    into,
    values: { value: values },
    record: local(action, values),
    address,
    place: at(line),
  });
  const set = (name: string, value: unknown, address: string, line: number) => ({ kind: 'assign', name, value: { value }, address, place: at(line) });
  const bag = { name: 'bag', path: ['entries'] };
  const valueIn = (steps: ReturnType<typeof buildDebugSteps>, index: number, name: string) => scopeAt(steps, index).find((entry) => entry.name === name);

  // bag = node { entries: <Item> }; land = (s) => { h = write bag-[:entries]-> { name: s } }; map(items, land)
  const filled = [
    { kind: 'recording', level: 'values', files: [] },
    statement('s0', 8),
    set('bag', { entries: [] }, 's0', 8),
    statement('s1', 9),
    set('land', null, 's1', 9),
    statement('s2', 12),
    ...['a', 'b', 'c'].flatMap((name, i) => [
      set('s', name, `s2.c0.i${i}`, 12),
      statement(`s2.c0.i${i}.s0`, 10),
      write(`s2.c0.i${i}.s0`, 10, bag, { name }),
      set('h', { name }, `s2.c0.i${i}.s0`, 10),
    ]),
    statement('s3', 13),
  ];

  it('holds what a function the frame called wrote into it', () => {
    const steps = buildDebugSteps({ trace: filled, firedFunction: 'go' });
    const end = steps.length - 1;
    expect(valueIn(steps, end, 'bag')).toEqual({ name: 'bag', value: { value: { entries: [{ name: 'a' }, { name: 'b' }, { name: 'c' }] } }, fresh: false });
    // As bound, before any write.
    expect(valueIn(steps, steps.findIndex((step) => step.address === 's1'), 'bag')?.value).toEqual({ value: { entries: [] } });
    // The step's own data is never written into.
    expect(steps[1].sets[0].value).toEqual({ value: { entries: [] } });
  });

  it("says written, not 'not landed', for a write into it", () => {
    const steps = buildDebugSteps({ trace: filled, firedFunction: 'go' });
    const first = steps.findIndex((step) => step.kind === 'write');
    expect(steps[first].title).toBe('Writes into bag');
    expect(linesRan(steps, first, 'sha256:root').get(10)?.inline).toBe('h = {"name":"a"}');
    expect(writesUpTo(steps, first).map((w) => [w.outcome, w.into])).toEqual([['not_landed', bag]]);
  });

  it('a write to a connected system keeps its wording', () => {
    const steps = buildDebugSteps({
      trace: [statement('s0', 2), { kind: 'write', outcome: 'not_landed', address: 's0', place: at(2), record: { target: 'slack:message', action: 'create', values: {} } }],
      firedFunction: 'go',
    });
    expect(steps[1].title).toBe('Writes a message: not landed');
    expect(linesRan(steps, 1, 'sha256:root').get(2)?.inline).toBe('not landed');
  });

  // bag = …; h = write bag-[:entries]-> { name: "a" }; write h { name: "b" };
  // write bag-[:entries]-> { name: "c" }; bag-[e:entries]-> { write e { name: "z" } }
  const updated = [
    { kind: 'recording', level: 'values', files: [] },
    statement('s0', 6),
    set('bag', { entries: [] }, 's0', 6),
    statement('s1', 7),
    write('s1', 7, bag, { name: 'a' }),
    set('h', { name: 'a' }, 's1', 7),
    statement('s2', 8),
    write('s2', 8, { name: 'h', path: [] }, { name: 'b' }, 'update'),
    statement('s3', 9),
    write('s3', 9, bag, { name: 'c' }),
    statement('s4', 10),
    { kind: 'block', root: 'bag-[e:entries]->', positions: 2, recorded: 2, address: 's4', place: at(10) },
    set('e', { name: 'b' }, 's4.i0', 10),
    statement('s4.i0.s0', 11),
    write('s4.i0.s0', 11, { name: 'e', path: [] }, { name: 'z' }, 'update'),
    set('e', { name: 'c' }, 's4.i1', 10),
    statement('s4.i1.s0', 11),
    write('s4.i1.s0', 11, { name: 'e', path: [] }, { name: 'z' }, 'update'),
    statement('s5', 14),
  ];

  it('merges a landing updated in place, in the graph and in the name that holds it', () => {
    const steps = buildDebugSteps({ trace: updated, firedFunction: 'go' });
    const index = (address: string) => steps.findIndex((step) => step.address === address);
    const s2 = index('s2');
    expect(steps[s2].title).toBe('Writes into h');
    expect(valueIn(steps, s2, 'bag')).toEqual({ name: 'bag', value: { value: { entries: [{ name: 'b' }] } }, fresh: true });
    expect(valueIn(steps, s2, 'h')).toEqual({ name: 'h', value: { value: { name: 'b' } }, fresh: true });
    expect(valueIn(steps, index('s3'), 'bag')?.value).toEqual({ value: { entries: [{ name: 'b' }, { name: 'c' }] } });
    // Inside the walk: the alias and the graph both change.
    const firstPass = index('s4.i0.s0');
    expect(valueIn(steps, firstPass, 'e')?.value).toEqual({ value: { name: 'z' } });
    expect(valueIn(steps, firstPass, 'bag')?.value).toEqual({ value: { entries: [{ name: 'z' }, { name: 'c' }] } });
    // After it: both landings changed, and so did `h`, the first one.
    const end = steps.length - 1;
    expect(valueIn(steps, end, 'bag')?.value).toEqual({ value: { entries: [{ name: 'z' }, { name: 'z' }] } });
    expect(valueIn(steps, end, 'h')?.value).toEqual({ value: { name: 'z' } });
    expect(scopeAt(steps, end).some((entry) => entry.note !== undefined)).toBe(false);
  });

  it('never guesses which of two equal landings changed', () => {
    const twins = [
      { kind: 'recording', level: 'values', files: [] },
      statement('s0', 2),
      set('bag', { entries: [{ name: 'a' }, { name: 'a' }] }, 's0', 2),
      statement('s1', 3),
      { kind: 'block', root: 'bag-[e:entries]->', positions: 2, recorded: 2, address: 's1', place: at(3) },
      set('e', { name: 'a' }, 's1.i0', 3),
      statement('s1.i0.s0', 4),
      write('s1.i0.s0', 4, { name: 'e', path: [] }, { name: 'z' }, 'update'),
      statement('s2', 5),
    ];
    const steps = buildDebugSteps({ trace: twins, firedFunction: 'go' });
    expect(valueIn(steps, steps.length - 1, 'bag')).toEqual({
      name: 'bag',
      value: { value: { entries: [{ name: 'a' }, { name: 'a' }] } },
      fresh: false,
      note: 'some writes into it are not shown here',
    });
  });

  // g = node { companies: <Company> }; c = g.companies[0]; write c-[:people]-> { name: 'p' }
  const aliased = (companies: unknown[]) =>
    buildDebugSteps({
      trace: [
        statement('s0', 2),
        set('g', { companies }, 's0', 2),
        statement('s1', 3),
        set('c', companies[0], 's1', 3),
        statement('s2', 4),
        write('s2', 4, { name: 'c', path: ['people'] }, { name: 'p' }),
        statement('s3', 5),
      ],
      firedFunction: 'go',
    });

  it("shows a write through an alias of a landing in another graph, in that graph too", () => {
    const steps = aliased([{ name: 'x', people: [] }, { name: 'y', people: [] }]);
    const end = steps.length - 1;
    expect(valueIn(steps, end, 'c')?.value).toEqual({ value: { name: 'x', people: [{ name: 'p' }] } });
    expect(valueIn(steps, end, 'g')).toEqual({
      name: 'g',
      value: { value: { companies: [{ name: 'x', people: [{ name: 'p' }] }, { name: 'y', people: [] }] } },
      fresh: false,
    });
  });

  it('says some writes are not shown on a graph where the alias could be any of several landings', () => {
    const steps = aliased([{ name: 'x', people: [] }, { name: 'x', people: [] }]);
    expect(valueIn(steps, steps.length - 1, 'g')).toEqual({
      name: 'g',
      value: { value: { companies: [{ name: 'x', people: [] }, { name: 'x', people: [] }] } },
      fresh: false,
      note: 'some writes into it are not shown here',
    });
  });

  it('says some writes are not shown on the graph holding the landing where the write cannot be shown exactly', () => {
    const steps = buildDebugSteps({
      trace: [
        statement('s0', 2),
        set('g', { companies: [{ name: 'x', people: [] }] }, 's0', 2),
        statement('s1', 3),
        set('c', { name: 'x', people: [] }, 's1', 3),
        statement('s2', 4),
        write('s2', 4, { name: 'c', path: ['people'] }, { name: 'p' }, 'update'),
        statement('s3', 5),
      ],
      firedFunction: 'go',
    });
    expect(valueIn(steps, steps.length - 1, 'g')).toMatchObject({ note: 'some writes into it are not shown here' });
  });

  it('says iterations not recorded on a graph an in-place write in a walk changed', () => {
    const steps = buildDebugSteps({
      trace: [
        statement('s0', 2),
        set('bag', { entries: [{ name: 'a' }] }, 's0', 2),
        statement('s1', 3),
        { kind: 'block', root: 'bag-[e:entries]->', positions: 30, recorded: 1, address: 's1', place: at(3) },
        set('e', { name: 'a' }, 's1.i0', 3),
        statement('s1.i0.s0', 4),
        write('s1.i0.s0', 4, { name: 'e', path: [] }, { name: 'z' }, 'update'),
        statement('s2', 5),
      ],
      firedFunction: 'go',
    });
    expect(valueIn(steps, steps.length - 1, 'bag')).toMatchObject({
      value: { value: { entries: [{ name: 'z' }] } },
      note: 'some writes into it are not shown here (iterations 2 to 30 not recorded)',
    });
  });

  const oneWrite = (into: { name: string; path: string[] }, action: string, bound: unknown = { entries: [] }) => {
    const steps = buildDebugSteps({
      trace: [statement('s0', 2), set('bag', bound, 's0', 2), statement('s1', 3), write('s1', 3, into, { name: 'a' }, action), statement('s2', 4)],
      firedFunction: 'go',
    });
    return valueIn(steps, steps.length - 1, 'bag');
  };

  it('leaves the graph as it was, and says so, where a write cannot be shown exactly', () => {
    const note = 'some writes into it are not shown here';
    // A merge by `unique by` does not say which landing it merged into.
    expect(oneWrite(bag, 'update')).toMatchObject({ value: { value: { entries: [] } }, note });
    // A path of two edges: the landing at the first hop is not on the trace.
    expect(oneWrite({ name: 'bag', path: ['entries', 'tags'] }, 'create')).toMatchObject({ value: { value: { entries: [] } }, note });
    // A record recorded without its edges has no list to add to.
    expect(oneWrite(bag, 'create', { title: 'x' })).toMatchObject({ value: { value: { title: 'x' } }, note });
  });

  it('a write that changed nothing changes nothing', () => {
    expect(oneWrite(bag, 'noop')).toEqual({ name: 'bag', value: { value: { entries: [] } }, fresh: false });
  });

  it('counts a landing past a list the trace cut, without drawing it', () => {
    const steps = buildDebugSteps({
      trace: [
        statement('s0', 2),
        { kind: 'assign', name: 'bag', value: { value: { entries: [{ name: '0' }] }, cuts: [{ at: '/entries', items: 21 }] }, address: 's0', place: at(2) },
        statement('s1', 3),
        write('s1', 3, bag, { name: 'a' }),
      ],
      firedFunction: 'go',
    });
    expect(valueIn(steps, steps.length - 1, 'bag')?.value).toEqual({ value: { entries: [{ name: '0' }] }, cuts: [{ at: '/entries', items: 22 }] });
  });

  it('a name another frame binds is that frame’s graph, not this one', () => {
    const steps = buildDebugSteps({
      trace: [
        statement('s0', 2),
        set('bag', { entries: [] }, 's0', 2),
        statement('s1', 3),
        { kind: 'call', callee: 'fill', frame: 's1.c0', args: { bag: { value: { entries: [] } } }, address: 's1', place: at(3) },
        statement('s1.c0.s0', 8),
        write('s1.c0.s0', 8, bag, { name: 'a' }),
        statement('s2', 4),
      ],
      firedFunction: 'go',
    });
    expect(valueIn(steps, steps.length - 1, 'bag')?.value).toEqual({ value: { entries: [] } });
  });

  it('says some writes are not shown after a walk whose passes past the recorded ones wrote too', () => {
    const steps = buildDebugSteps({
      trace: [
        statement('s0', 2),
        set('bag', { entries: [] }, 's0', 2),
        statement('s1', 3),
        { kind: 'block', root: 'items', positions: 30, recorded: 1, address: 's1', place: at(3) },
        statement('s1.i0.s0', 4),
        write('s1.i0.s0', 4, bag, { name: 'a' }),
        statement('s2', 5),
      ],
      firedFunction: 'go',
    });
    const inside = steps.findIndex((step) => step.address === 's1.i0.s0');
    expect(valueIn(steps, inside, 'bag')).not.toHaveProperty('note');
    expect(valueIn(steps, steps.length - 1, 'bag')).toMatchObject({
      value: { value: { entries: [{ name: 'a' }] } },
      note: 'some writes into it are not shown here (iterations 2 to 30 not recorded)',
    });
  });

  // map(items, land) over 25 items with 20 followed: listen-fire 0.16.4 traces the built-in's own
  // `block` at the call's address (`s2.c0`), then each member under it.
  const capped = (members: number) => [
    { kind: 'recording', level: 'values', files: [] },
    statement('s0', 8),
    set('bag', { entries: [] }, 's0', 8),
    statement('s2', 12),
    { kind: 'block', root: 'map', positions: 25, recorded: members, address: 's2.c0', place: at(12) },
    ...Array.from({ length: members }, (_, i) => [
      set('s', `m${i}`, `s2.c0.i${i}`, 12),
      statement(`s2.c0.i${i}.s0`, 10),
      write(`s2.c0.i${i}.s0`, 10, bag, { name: `m${i}` }),
    ]).flat(),
    statement('s3', 13),
  ];

  it('treats a collection built-in\'s count as a walk\'s: one step in its statement, then the iterations it did not record', () => {
    const steps = buildDebugSteps({ trace: capped(20), firedFunction: 'go' });
    const call = steps.findIndex((step) => step.kind === 'walk');
    expect(steps[call]).toMatchObject({ address: 's2', frame: '', depth: 0, title: 'Goes through 25 items' });
    expect(steps.filter((step) => step.kind === 'skipped')).toEqual([
      expect.objectContaining({ title: 'Iterations 21 to 25 not recorded', address: 's2', frame: '', skipped: { from: 21, to: 25, of: 's2.c0' } }),
    ]);
    // The skipped step sits where the built-in ends, before the next statement.
    expect(steps.map((step) => step.address).slice(-2)).toEqual(['s2', 's3']);
    // Its members are inside it: stepping over the call lands on the next statement.
    expect(steps[stepOver(steps, call)].address).toBe('s3');
  });

  it('says which iterations a collection built-in did not record, on the graph its members wrote into', () => {
    const steps = buildDebugSteps({ trace: capped(20), firedFunction: 'go' });
    const inside = steps.findIndex((step) => step.address === 's2.c0.i19.s0');
    expect(valueIn(steps, inside, 'bag')).toBeUndefined();
    const end = valueIn(steps, steps.length - 1, 'bag');
    expect(end?.value).toMatchObject({ value: { entries: expect.arrayContaining([{ name: 'm0' }, { name: 'm19' }]) } });
    expect(end?.note).toBe('some writes into it are not shown here (iterations 21 to 25 not recorded)');
  });

  it('adds no note where every member was recorded, or none wrote into the graph', () => {
    const whole = buildDebugSteps({ trace: capped(25), firedFunction: 'go' });
    expect(whole.some((step) => step.kind === 'skipped')).toBe(false);
    expect(valueIn(whole, whole.length - 1, 'bag')).not.toHaveProperty('note');
    const other = buildDebugSteps({
      trace: [
        ...capped(20).slice(0, 3),
        set('other', { entries: [] }, 's0', 8),
        ...capped(20).slice(3),
      ],
      firedFunction: 'go',
    });
    expect(valueIn(other, other.length - 1, 'other')).not.toHaveProperty('note');
  });
});
