// The entries the run page hands the debugger, from a trace shaped as the
// platform stores it: places on the run's steps, values joined back by
// segmentsOf. The step model's own fixtures skip this path.

import { buildDebugSteps, scopeAt } from 'platform-constants/run_steps';
import { splitValues, joinValues } from '../../step_values/split';
import { placedEntries } from '../run_page';

const at = { file: 'sha256:root', line: 3, col: 3 };

describe('placedEntries', () => {
  it('keeps the fired call, its arguments joined, so Scope starts with them', () => {
    const stored = [
      { kind: 'recording', files: [] },
      { kind: 'call', frame: '', callee: 'real_scope', args: { go: { value: { Text: 'hi' } } } },
      { kind: 'statement', address: 's0', place: at },
    ];
    const { places, values } = splitValues(stored);
    expect(places[1]).not.toHaveProperty('args');
    const segment = { valuesKey: 'k', entries: joinValues(places, values), valuesKept: true, writes: [] };

    const trace = placedEntries(segment, false);
    const steps = buildDebugSteps({ trace, firedFunction: 'real_scope' });
    expect(scopeAt(steps, 0).map((item) => item.name)).toEqual(['go']);
  });

  it('still drops other unplaced entries', () => {
    const segment = {
      valuesKey: null,
      entries: [{ kind: 'call', frame: 's0.c0', callee: 'x' }, { kind: 'gate', outcome: true }],
      valuesKept: false,
      writes: [],
    };
    expect(placedEntries(segment, false)).toEqual([]);
  });

  it("keeps a segment's values_left_out only while its values are kept", () => {
    const stored = [
      { kind: 'recording', level: 'values', files: [] },
      { kind: 'statement', address: 's0', place: at },
      { kind: 'assign', name: 'big', address: 's0', place: at },
      { kind: 'values_left_out', steps: 1 },
    ];
    const { places, values } = splitValues(stored);
    const kept = placedEntries({ valuesKey: 'k', entries: joinValues(places, values), valuesKept: true, writes: [] }, false);
    expect(kept).toContainEqual({ kind: 'values_left_out', steps: 1 });
    const steps = buildDebugSteps({ trace: kept, firedFunction: 'go' });
    expect(scopeAt(steps, 1)).toEqual([{ name: 'big', value: { leftOut: 'value_limit' }, fresh: true }]);

    // Deleted by the sweep: every value is gone, and none is blamed on the limit.
    const deleted = placedEntries({ valuesKey: 'k', entries: joinValues(places, null), valuesKept: false, writes: [] }, false);
    expect(deleted.some((entry) => (entry as { kind: string }).kind === 'values_left_out')).toBe(false);
    expect(scopeAt(buildDebugSteps({ trace: deleted, firedFunction: 'go' }), 1)).toEqual([{ name: 'big', value: null, fresh: true }]);
  });

  it("keeps a write's into at the places level, and joins its record", () => {
    const stored = [
      { kind: 'recording', level: 'values', files: [] },
      { kind: 'statement', address: 's0', place: at },
      { kind: 'write', outcome: 'not_landed', writeIndex: 0, into: { name: 'bag', path: ['entries'] }, values: { value: { name: 'a' } }, address: 's0', place: at },
    ];
    const { places, values } = splitValues(stored);
    // A name, not data: it stays on the run's steps even with values off.
    expect(places[2]).toEqual({ kind: 'write', outcome: 'not_landed', writeIndex: 0, into: { name: 'bag', path: ['entries'] }, address: 's0', place: at });
    const plan = { adapterType: 'local', recordType: 'entries', outcome: 'create', committed: false, writtenValues: { name: 'a' } };
    const trace = placedEntries({ valuesKey: null, entries: places, valuesKept: false, writes: [plan] }, false);
    expect(trace[2]).toMatchObject({ into: { name: 'bag', path: ['entries'] }, record: { target: 'local:entries', action: 'create', values: { name: 'a' } } });
    expect(buildDebugSteps({ trace, firedFunction: 'go' })[1].title).toBe('Writes into bag: written');
  });
  it("keeps a collection built-in's count at the places level, so the debugger says what it did not record", () => {
    const stored = [
      { kind: 'recording', level: 'values', files: [] },
      { kind: 'statement', address: 's0', place: at },
      { kind: 'assign', name: 'bag', value: { value: { entries: [] } }, address: 's0', place: at },
      { kind: 'statement', address: 's1', place: at },
      { kind: 'block', root: 'map', positions: 25, recorded: 2, address: 's1.c0', place: at },
      ...[0, 1].flatMap((i) => [
        { kind: 'statement', address: `s1.c0.i${i}.s0`, place: at },
        { kind: 'write', outcome: 'not_landed', writeIndex: i, into: { name: 'bag', path: ['entries'] }, values: { value: { name: `m${i}` } }, address: `s1.c0.i${i}.s0`, place: at },
      ]),
      { kind: 'statement', address: 's2', place: at },
    ];
    const { places, values } = splitValues(stored);
    expect(places[4]).toEqual({ kind: 'block', root: 'map', positions: 25, recorded: 2, address: 's1.c0', place: at });
    const plan = (i: number) => ({ adapterType: 'local', recordType: 'entries', outcome: 'create', committed: false, writtenValues: { name: `m${i}` } });
    const trace = placedEntries({ valuesKey: 'k', entries: joinValues(places, values), valuesKept: true, writes: [plan(0), plan(1)] }, false);
    const steps = buildDebugSteps({ trace, firedFunction: 'go' });
    expect(steps.map((step) => step.title)).toContain('Iterations 3 to 25 not recorded');
    expect(scopeAt(steps, steps.length - 1).find((item) => item.name === 'bag')?.note).toBe(
      'some writes into it are not shown here (iterations 3 to 25 not recorded)',
    );
  });
});
