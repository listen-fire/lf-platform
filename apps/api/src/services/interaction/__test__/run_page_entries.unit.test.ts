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
});
