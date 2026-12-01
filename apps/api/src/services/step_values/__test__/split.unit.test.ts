import type { MovementTraceEntry } from 'movement-engine/public/trace';

import { VALUE_MEMBERS, joinValues, splitValues } from '../split';

const place = { file: 'sha256:abc', line: 3, col: 3 };
const v = (value: unknown) => ({ value });

/** One entry of every kind, each value member holding a sentinel. */
const EVERY_KIND: MovementTraceEntry[] = [
  { kind: 'recording', traceVersion: 1, level: 'values', files: [{ file: 'sha256:abc', path: null }] },
  { kind: 'statement', address: 's0', place },
  { kind: 'assign', name: 'line', value: v('ZQX-EVENT'), address: 's0', place },
  { kind: 'call', callee: 'greet', frame: 's0.c0', args: { name: v('ZQX-EVENT') }, address: 's0', place },
  { kind: 'return', callee: 'greet', frame: 's0.c0', value: v('ZQX-RETURN'), address: 's0', place },
  { kind: 'gate', outcome: true, reads: { line: v('ZQX-READ') }, address: 's1', place },
  { kind: 'write', outcome: 'landed', writeIndex: 0, modes: { text: 'fill' }, values: v({ text: 'ZQX-WRITE' }), address: 's2', place },
  { kind: 'write', outcome: 'failed', error: v('ZQX-ERROR'), address: 's2', place },
  { kind: 'ai', prompt: 'ZQX-PROMPT', hasValue: true, model: 'm' },
  { kind: 'field_miss', binding: 'run', field: 'Txt', available: ['ZQX-FIELD'] },
  {
    kind: 'extraction',
    inputChars: 10,
    emissions: { Person: 1 },
    files: [{ name: 'ZQX-FILE', chars: 3 }],
    reply: { why: ['retried'], keys: [], sample: 'ZQX-REPLY' },
    retried: ['ZQX-RETRY'],
    entities: { Person: [{ fields: { name: 'ZQX-AI' } }] },
    coerced: { 'Person.kind': ['ZQX-COERCED'] },
  },
  { kind: 'read', name: 'ZQX-NAME', contentType: 'ZQX-TYPE', unreadable: 'no_text', detail: 'ZQX-DETAIL' },
  { kind: 'plugin', plugin: 'p', durationMs: 1, url: 'ZQX-URL', fields: ['ZQX-F'], outcome: 'ZQX-OUT', args: { a: v('ZQX-ARG') }, result: v('ZQX-RES') },
  { kind: 'warning', code: 'SOMETHING', message: 'ZQX-WARN' },
  { kind: 'block', root: 'r', positions: 10000, recorded: 20, landed: [v('ZQX-LANDED')] },
  { kind: 'chunks', pieces: 1, sizes: [3], unit: 'chars', mode: 'size' },
  { kind: 'failure', code: 'FAIL', message: v('ZQX-FAIL'), address: 's3', place },
  { kind: 'parked', address: 's4', place },
  { kind: 'values_left_out', steps: 2 },
];

describe('splitValues', () => {
  it('lists every kind the engine traces', () => {
    const kinds = new Set(EVERY_KIND.map((entry) => entry.kind));
    expect([...kinds].sort()).toEqual(Object.keys(VALUE_MEMBERS).sort());
  });

  it('leaves no value member, and no sentinel, in the places', () => {
    const { places } = splitValues(EVERY_KIND);
    expect(JSON.stringify(places)).not.toContain('ZQX-');
    for (const entry of places) {
      const members: readonly string[] = VALUE_MEMBERS[entry.kind as keyof typeof VALUE_MEMBERS];
      for (const member of members) expect(entry).not.toHaveProperty(member);
    }
  });

  it('keeps what places carry: positions, outcomes, counts and the write index', () => {
    const { places } = splitValues(EVERY_KIND);
    expect(places[6]).toEqual({ kind: 'write', outcome: 'landed', writeIndex: 0, modes: { text: 'fill' }, address: 's2', place });
    expect(places[14]).toEqual({ kind: 'block', root: 'r', positions: 10000, recorded: 20 });
  });

  it('round-trips through joinValues', () => {
    const { places, values } = splitValues(EVERY_KIND);
    expect(values).toHaveLength(places.length);
    expect(joinValues(places, values)).toEqual(EVERY_KIND);
  });

  it('marks an entry with nothing split off it as null', () => {
    const { values } = splitValues(EVERY_KIND);
    expect(values[0]).toBeNull();
    expect(values[1]).toBeNull();
    expect(values[2]).toEqual({ value: v('ZQX-EVENT') });
  });

  it('keeps the cost cap warning, whose message names the cap and nothing the run read', () => {
    const { places } = splitValues([{ kind: 'warning', code: 'RUN_PAUSED_COST_CAP', message: 'paused at the $1 cap' }]);
    expect(places[0]).toEqual({ kind: 'warning', code: 'RUN_PAUSED_COST_CAP', message: 'paused at the $1 cap' });
  });

  it('withholds every member of a kind this release does not know', () => {
    const { places, values } = splitValues([{ kind: 'from_the_future', secret: 'ZQX-NEW' }]);
    expect(places).toEqual([{ kind: 'from_the_future' }]);
    expect(values).toEqual([{ secret: 'ZQX-NEW' }]);
  });

  it('joinValues with no values leaves the places', () => {
    const { places } = splitValues(EVERY_KIND);
    expect(joinValues(places, null)).toEqual(places);
  });
});
