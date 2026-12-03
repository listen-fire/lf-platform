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
    expect(VALUE_LIMIT_RAN_OUT).toBe("the run's value limit (4 MB) ran out before this step");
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
