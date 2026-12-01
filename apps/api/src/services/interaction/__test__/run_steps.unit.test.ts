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

describe('shortValue', () => {
  it('says what is missing, unrecorded or long', () => {
    expect(shortValue(null)).toBe('values not kept');
    expect(shortValue({ value: null, unrecorded: 'a function' })).toBe('a function');
    expect(shortValue({ value: 'x'.repeat(100) })).toHaveLength(48);
    expect(shortValue({ value: { a: 1 } })).toBe('{"a":1}');
  });
});
