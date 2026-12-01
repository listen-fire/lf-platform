// A run's trace without the event's or a connected system's data, and that data
// apart. The platform stores the first on the run's steps and the second, only
// when the run keeps values, in `automations.run_step_values`. It strips every
// trace it stores, whatever engine wrote it: a carried version's engine takes
// no recording option, so "values off stores nothing" has to hold here too.

import type { MovementTraceEntry } from 'movement-engine/public/trace';

/**
 * Every member that carries the event's or a connected system's data, by kind:
 * the contract's "What none and places strip" (listen-fire
 * `docs/contracts/run-trace.md`), plus the members recording adds at `values`.
 * A kind the engine adds fails the type-check here until it is listed.
 */
export const VALUE_MEMBERS = {
  ai: ['prompt'],
  field_miss: ['available'],
  extraction: ['files', 'reply', 'retried', 'entities', 'coerced'],
  read: ['name', 'contentType', 'detail'],
  plugin: ['url', 'fields', 'outcome', 'args', 'result'],
  warning: ['message'],
  gate: ['reads'],
  block: ['landed'],
  chunks: [],
  recording: [],
  statement: [],
  assign: ['value'],
  call: ['args'],
  return: ['value'],
  write: ['values', 'error'],
  failure: ['message'],
  parked: [],
  values_left_out: [],
} as const satisfies Record<MovementTraceEntry['kind'], readonly string[]>;

/** The one warning whose message the engine keeps below `values`: it names
 *  the cap the run paused at, not anything the run read. */
const COST_CAP_WARNING = 'RUN_PAUSED_COST_CAP';

/** One stored trace entry: an object with its kind, whatever its members. */
export type StoredEntry = Record<string, unknown>;

/** What one entry had split off it: null when it carried no value member. */
export type EntryValues = Record<string, unknown> | null;

function isEntry(value: unknown): value is StoredEntry {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isKind(kind: unknown): kind is keyof typeof VALUE_MEMBERS {
  return typeof kind === 'string' && Object.prototype.hasOwnProperty.call(VALUE_MEMBERS, kind);
}

function valueMembersOf(entry: StoredEntry): readonly string[] {
  const kind = entry.kind;
  // A kind this release does not know: everything but its kind is withheld,
  // so an engine newer than the platform cannot leak through an unlisted member.
  if (!isKind(kind)) return Object.keys(entry).filter((key) => key !== 'kind');
  if (kind === 'warning' && entry.code === COST_CAP_WARNING) return [];
  return VALUE_MEMBERS[kind];
}

export function splitValues(entries: readonly unknown[]): { places: StoredEntry[]; values: EntryValues[] } {
  const places: StoredEntry[] = [];
  const values: EntryValues[] = [];
  for (const entry of entries) {
    if (!isEntry(entry)) continue;
    const members = valueMembersOf(entry);
    const kept: StoredEntry = {};
    const split: StoredEntry = {};
    let any = false;
    for (const [key, value] of Object.entries(entry)) {
      if (members.includes(key)) {
        split[key] = value;
        any = true;
      } else {
        kept[key] = value;
      }
    }
    places.push(kept);
    values.push(any ? split : null);
  }
  return { places, values };
}

/** Whether any entry had a value split off it. */
export function anyValues(values: readonly EntryValues[]): boolean {
  return values.some((value) => value !== null);
}

/** The trace with its values joined back, entry by entry. No values (`null`,
 *  the run kept none or they were deleted) leaves the places as they are. */
export function joinValues(places: readonly unknown[], values: readonly unknown[] | null): unknown[] {
  if (values === null) return [...places];
  return places.map((entry, index) => {
    const split = values[index];
    return isEntry(entry) && isEntry(split) ? { ...entry, ...split } : entry;
  });
}

/**
 * What recording added to the trace, by kind: `true` for a kind only a
 * recorded run traces, else the members recording added to one of the kinds
 * traced before it. MCP `inspectRun` keeps the trace it had before (agents pay
 * per token), so it drops these, and every entry's `address` and `place`.
 */
const RECORDING_ADDED = {
  ai: [],
  field_miss: [],
  extraction: [],
  read: [],
  plugin: ['args', 'result'],
  warning: [],
  gate: ['reads'],
  block: ['recorded', 'landed'],
  chunks: [],
  recording: true,
  statement: true,
  assign: true,
  call: true,
  return: true,
  write: true,
  failure: true,
  parked: true,
  values_left_out: true,
} as const satisfies Record<MovementTraceEntry['kind'], readonly string[] | true>;

/** A recorded trace in the shape it had before recording existed. */
export function traceBeforeRecording(entries: readonly unknown[]): StoredEntry[] {
  const out: StoredEntry[] = [];
  for (const entry of entries) {
    if (!isEntry(entry)) continue;
    const kind = entry.kind;
    if (!isKind(kind)) continue;
    const added = RECORDING_ADDED[kind];
    if (added === true) continue;
    const dropped: readonly string[] = [...added, 'address', 'place'];
    out.push(Object.fromEntries(Object.entries(entry).filter(([key]) => !dropped.includes(key))));
  }
  return out;
}
