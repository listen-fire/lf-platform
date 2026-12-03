// The step model of a recorded run, shared by the api's tests and the run page.
// It turns the run's placed trace into the steps a debugger walks: each step is
// one statement at one place, with the frame it ran in, what it set, and how a
// condition or a write came out. One pass over the trace, so a long run stays
// linear.
//
// A step's file and line come from the trace's `place`, never from order. The
// call stack is read off each entry's `address` (each `.c k` part opens a
// frame); a frame's name comes from the `call` entry that opened it, anywhere
// earlier in the run, because a resumed segment re-enters frames without new
// `call` entries.

import { STEP_VALUE_BYTES_WORDS } from './step_values';

/** Where a step's statement is written (listen-fire `docs/contracts/run-trace.md`). */
export interface TracePlace {
  file: string;
  line: number;
  col: number;
}

/** A value as the trace records it: cut, or not recorded, and saying so. */
export interface RecordedValue {
  value: unknown;
  cuts?: Array<{ at: string; chars: number } | { at: string; items: number }>;
  unrecorded?: string;
}

/** The record a write stored, as the run page joins it to its `write` entry. */
export interface StepWriteRecord {
  target: string;
  action: string;
  externalId: string | null;
  committed: boolean;
  values: Record<string, unknown>;
}

export type StepKind =
  | 'start'
  | 'value'
  | 'call'
  | 'condition'
  | 'walk'
  | 'skipped'
  | 'ai'
  | 'read'
  | 'write'
  | 'wait'
  | 'failure'
  | 'statement';

export type WriteOutcome = 'landed' | 'not_landed' | 'failed';

export interface DebugStep {
  kind: StepKind;
  place: TracePlace | null;
  /** The statement's address; '' for the run's start. */
  address: string;
  /** The address of the body the step runs in; '' for the fired function. */
  frame: string;
  depth: number;
  entries: Array<Record<string, unknown>>;
  title: string;
  sets: Array<{ name: string; value: ShownValue }>;
  outcome?: boolean | WriteOutcome | 'failed';
  skipped?: { from: number; to: number };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function placeOf(entry: Record<string, unknown>): TracePlace | null {
  const place = entry.place;
  if (!isObject(place)) return null;
  const { file, line, col } = place;
  return typeof file === 'string' && typeof line === 'number' && typeof col === 'number' ? { file, line, col } : null;
}

export function recordedValueOf(value: unknown): RecordedValue | null {
  if (!isObject(value) || !('value' in value)) return null;
  return {
    value: value.value,
    ...(Array.isArray(value.cuts) ? { cuts: value.cuts.filter(isCut) } : {}),
    ...(typeof value.unrecorded === 'string' ? { unrecorded: value.unrecorded } : {}),
  };
}

/** A value the run's value budget refused: the engine kept the step's place,
 *  not its value. */
export interface ValueLeftOut {
  leftOut: 'value_limit';
}

/** What a name shows: the value the trace recorded, a value the budget
 *  refused, or null where the run kept no values (values off, or deleted). */
export type ShownValue = RecordedValue | ValueLeftOut | null;

export function isLeftOut(value: ShownValue): value is ValueLeftOut {
  return value !== null && 'leftOut' in value;
}

const LEFT_OUT: ValueLeftOut = { leftOut: 'value_limit' };

/** What a value the budget refused says, wherever it is shown. */
export const VALUE_LIMIT_RAN_OUT = `the run's value limit (${STEP_VALUE_BYTES_WORDS}) ran out before this step`;

function isCut(cut: unknown): cut is { at: string; chars: number } | { at: string; items: number } {
  return isObject(cut) && typeof cut.at === 'string' && (typeof cut.chars === 'number' || typeof cut.items === 'number');
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** The frames an address runs in, outermost first: '' for the fired
 *  function, then each body a call entered (`s4.c0`). */
export function framesOf(address: string): string[] {
  const frames = [''];
  if (address === '') return frames;
  const parts = address.split('.');
  for (let i = 0; i < parts.length; i += 1) {
    if (/^c\d+$/.test(parts[i])) frames.push(parts.slice(0, i + 1).join('.'));
  }
  return frames;
}

function isWriteOutcome(value: unknown): value is WriteOutcome {
  return value === 'landed' || value === 'not_landed' || value === 'failed';
}

/** The step's kind by the most telling entry it holds. */
function kindOf(entries: Array<Record<string, unknown>>): StepKind {
  const kinds = new Set(entries.map((entry) => text(entry.kind)));
  if (kinds.has('failure')) return 'failure';
  if (kinds.has('parked')) return 'wait';
  if (kinds.has('write')) return 'write';
  if (kinds.has('call')) return 'call';
  if (kinds.has('gate')) return 'condition';
  if (kinds.has('extraction') || kinds.has('ai')) return 'ai';
  if (kinds.has('read') || kinds.has('plugin')) return 'read';
  if (kinds.has('block')) return 'walk';
  if (kinds.has('assign')) return 'value';
  return 'statement';
}

function titleOf(kind: StepKind, entries: Array<Record<string, unknown>>): string {
  const first = (k: string) => entries.find((entry) => entry.kind === k);
  switch (kind) {
    case 'failure':
      return `Failed (${text(first('failure')?.code)})`;
    case 'wait':
      return 'Waits here, then resumes';
    case 'write': {
      const write = first('write');
      const target = isObject(write?.record) ? text(write?.record.target) : '';
      // `slack:message` → `message`: the panel beside it names the record in full.
      const record = target.includes(':') ? target.slice(target.indexOf(':') + 1) : target;
      const outcome = text(write?.outcome).replace('_', ' ');
      return record !== '' ? `Writes a ${record}: ${outcome}` : `Writes: ${outcome}`;
    }
    case 'call':
      return `Calls ${text(first('call')?.callee)}`;
    case 'condition':
      return `Condition is ${first('gate')?.outcome === true ? 'true' : 'false'}`;
    case 'ai':
      return 'Asks the AI';
    case 'read':
      return 'Reads';
    case 'walk': {
      const block = first('block');
      return typeof block?.positions === 'number' ? `Goes through ${block.positions.toLocaleString('en-US')} items` : 'Goes through items';
    }
    case 'value': {
      const names = entries.filter((entry) => entry.kind === 'assign').map((entry) => text(entry.name));
      return `Sets ${names.join(', ')}`;
    }
    case 'start':
    case 'skipped':
    case 'statement':
      return 'Runs';
  }
}

function outcomeOf(kind: StepKind, entries: Array<Record<string, unknown>>): DebugStep['outcome'] {
  if (kind === 'failure') return 'failed';
  if (kind === 'write') {
    const outcome = entries.find((entry) => entry.kind === 'write')?.outcome;
    return isWriteOutcome(outcome) ? outcome : undefined;
  }
  if (kind === 'condition') {
    const outcome = entries.find((entry) => entry.kind === 'gate')?.outcome;
    return typeof outcome === 'boolean' ? outcome : undefined;
  }
  return undefined;
}

function finish(
  step: { place: TracePlace; address: string; entries: Array<Record<string, unknown>> },
  refused: ReadonlySet<Record<string, unknown>>,
): DebugStep {
  const kind = kindOf(step.entries);
  const frames = framesOf(step.address);
  const outcome = outcomeOf(kind, step.entries);
  return {
    kind,
    place: step.place,
    address: step.address,
    frame: frames[frames.length - 1],
    depth: frames.length - 1,
    entries: step.entries,
    title: titleOf(kind, step.entries),
    sets: step.entries
      .filter((entry) => entry.kind === 'assign')
      .map((entry) => ({ name: text(entry.name), value: refused.has(entry) ? LEFT_OUT : recordedValueOf(entry.value) })),
    ...(outcome !== undefined ? { outcome } : {}),
  };
}

function plural(n: number): string {
  return n.toLocaleString('en-US');
}

/**
 * The `assign` entries whose value the run's value budget refused. The engine
 * admits each entry's values whole or not at all, in trace order; a refused
 * entry keeps its place, and the segment's last entry (`values_left_out`)
 * counts the steps it refused (listen-fire `docs/contracts/run-trace.md`).
 * The count alone cannot say which: a smaller value after a refusal can still
 * fit. But at `values` an `assign` always carries its `value`, so a placed one
 * without it, in a segment that says it left values out, is one the budget
 * refused. A segment whose values the platform no longer keeps says nothing
 * here: the run page drops its `values_left_out`, so a deleted value is never
 * blamed on the budget.
 */
function refusedAssigns(trace: unknown[]): Set<Record<string, unknown>> {
  const refused = new Set<Record<string, unknown>>();
  let segment: { values: boolean; missing: Array<Record<string, unknown>> } = { values: false, missing: [] };
  for (const raw of trace) {
    if (!isObject(raw)) continue;
    if (raw.kind === 'recording') segment = { values: raw.level === 'values', missing: [] };
    if (raw.kind === 'assign' && segment.values && !('value' in raw) && placeOf(raw) !== null) segment.missing.push(raw);
    if (raw.kind === 'values_left_out' && typeof raw.steps === 'number' && raw.steps > 0) {
      for (const entry of segment.missing) refused.add(entry);
      segment.missing = [];
    }
  }
  return refused;
}

/** How many steps the run recorded without their values, for its budget. */
export function valuesLeftOut(trace: unknown[]): number {
  let steps = 0;
  for (const raw of trace) {
    if (isObject(raw) && raw.kind === 'values_left_out' && typeof raw.steps === 'number') steps += raw.steps;
  }
  return steps;
}

export function buildDebugSteps(input: { trace: unknown[]; firedFunction: string }): DebugStep[] {
  const refused = refusedAssigns(input.trace);
  const steps: DebugStep[] = [
    { kind: 'start', place: null, address: '', frame: '', depth: 0, entries: [], title: `${input.firedFunction} starts`, sets: [] },
  ];
  let open: { place: TracePlace; address: string; entries: Array<Record<string, unknown>> } | null = null;
  // Walks whose iterations past the cap were not recorded: one `skipped` step
  // goes in where the trace leaves the walk.
  const walks: Array<{ address: string; place: TracePlace; from: number; to: number }> = [];
  const leaveWalks = (nextAddress: string | null) => {
    while (walks.length > 0) {
      const walk = walks[walks.length - 1];
      if (nextAddress !== null && nextAddress.startsWith(`${walk.address}.`)) return;
      walks.pop();
      const frames = framesOf(walk.address);
      steps.push({
        kind: 'skipped',
        place: walk.place,
        address: walk.address,
        frame: frames[frames.length - 1],
        depth: frames.length - 1,
        entries: [],
        title: `Iterations ${plural(walk.from)} to ${plural(walk.to)} not recorded`,
        sets: [],
        skipped: { from: walk.from, to: walk.to },
      });
    }
  };
  const close = () => {
    if (open === null) return;
    const step = finish(open, refused);
    steps.push(step);
    const block = open.entries.find((entry) => entry.kind === 'block');
    if (block !== undefined && typeof block.recorded === 'number' && typeof block.positions === 'number' && block.recorded < block.positions) {
      walks.push({ address: open.address, place: open.place, from: block.recorded + 1, to: block.positions });
    }
    open = null;
  };
  for (const raw of input.trace) {
    if (!isObject(raw)) continue;
    const place = placeOf(raw);
    const address = typeof raw.address === 'string' ? raw.address : null;
    if (place === null || address === null) {
      // No statement calls the function a listen fires, so its `call` has no
      // place; the start step is where its arguments belong. A segment's
      // `values_left_out` has no place either: `refusedAssigns` has read it.
      if (raw.kind === 'call' && raw.frame === '') steps[0].entries.push(raw);
      continue;
    }
    // A new step: each statement, and any entry at another statement's
    // address, such as a call's return landing back in its caller's line.
    if (raw.kind === 'statement' || open === null || open.address !== address) {
      close();
      leaveWalks(address);
      open = { place, address, entries: [] };
    }
    if (raw.kind !== 'statement') open.entries.push(raw);
  }
  close();
  leaveWalks(null);
  return steps;
}

function isInsideIteration(step: DebugStep, of: DebugStep): boolean {
  return of.address !== '' && step.address.startsWith(`${of.address}.i`);
}

/** The next step at the same depth or shallower, past the current one's
 *  iterations: step over a call or a whole walk. */
export function stepOver(steps: DebugStep[], at: number): number {
  const current = steps[at];
  if (current === undefined) return at;
  for (let i = at + 1; i < steps.length; i += 1) {
    const step = steps[i];
    const ownSkip = step.kind === 'skipped' && step.address === current.address;
    if (step.depth <= current.depth && !isInsideIteration(step, current) && !ownSkip) return i;
  }
  return steps.length - 1;
}

/** The next step shallower than the current one: out of the current call. */
export function stepOut(steps: DebugStep[], at: number): number {
  const current = steps[at];
  if (current === undefined) return at;
  for (let i = at + 1; i < steps.length; i += 1) if (steps[i].depth < current.depth) return i;
  return steps.length - 1;
}

export function failureStep(steps: DebugStep[]): number | null {
  const index = steps.findIndex((step) => step.kind === 'failure');
  return index === -1 ? null : index;
}

/** The step whose `call` opened `frame`, at or before `at`. */
function callerOf(steps: DebugStep[], frame: string, at: number): { step: number; callee: string; args: Record<string, unknown> } | null {
  for (let i = Math.min(at, steps.length - 1); i >= 0; i -= 1) {
    const call = steps[i].entries.find((entry) => entry.kind === 'call' && entry.frame === frame);
    if (call !== undefined) return { step: i, callee: text(call.callee), args: isObject(call.args) ? call.args : {} };
  }
  return null;
}

/** A name a walk's head binds is set at the iteration's own address (`s0.i1`),
 *  and is in scope only inside that iteration. */
function isIterationBinding(address: string): boolean {
  return /(^|\.)i\d+$/.test(address);
}

function isWithin(address: string, container: string): boolean {
  return address === container || address.startsWith(`${container}.`);
}

/** The names in scope in the current step's frame, as of that step: the
 *  call's arguments (the fired function's too), then every name the frame
 *  set so far, a walk's alias only within its iteration. `fresh` marks what
 *  the current step set. */
export function scopeAt(steps: DebugStep[], at: number): Array<{ name: string; value: ShownValue; fresh: boolean }> {
  const current = steps[at];
  if (current === undefined) return [];
  const scope = new Map<string, { value: ShownValue; fresh: boolean }>();
  const caller = callerOf(steps, current.frame, at);
  if (caller !== null) {
    for (const [name, value] of Object.entries(caller.args)) scope.set(name, { value: recordedValueOf(value), fresh: false });
  }
  for (let i = caller?.step ?? 0; i <= at; i += 1) {
    if (steps[i].frame !== current.frame) continue;
    if (isIterationBinding(steps[i].address) && !isWithin(current.address, steps[i].address)) continue;
    for (const set of steps[i].sets) scope.set(set.name, { value: set.value, fresh: i === at });
  }
  return [...scope].map(([name, { value, fresh }]) => ({ name, value, fresh }));
}

/** The call stack at a step, innermost first: each frame's name, and the
 *  line it is at (the current line for the innermost, the call's for the rest). */
export function stackAt(
  steps: DebugStep[],
  at: number,
  firedFunction: string,
): Array<{ name: string; file: string; line: number; step: number }> {
  const current = steps[at];
  if (current === undefined || current.place === null) return [];
  const frames = framesOf(current.address);
  const stack: Array<{ name: string; file: string; line: number; step: number }> = [];
  let here = { file: current.place.file, line: current.place.line, step: at };
  for (let f = frames.length - 1; f >= 0; f -= 1) {
    const frame = frames[f];
    if (frame === '') {
      stack.push({ name: firedFunction, ...here });
      break;
    }
    const caller = callerOf(steps, frame, at);
    stack.push({ name: caller?.callee ?? 'a function', ...here });
    const callSite = caller === null ? null : steps[caller.step].place;
    if (caller === null || callSite === null) break;
    here = { file: callSite.file, line: callSite.line, step: caller.step };
  }
  return stack;
}

export interface WriteSoFar {
  step: number;
  file: string;
  line: number;
  outcome: WriteOutcome;
  values: RecordedValue | null;
  record: StepWriteRecord | null;
}

function writeRecordOf(value: unknown): StepWriteRecord | null {
  if (!isObject(value) || !isObject(value.values)) return null;
  return {
    target: text(value.target),
    action: text(value.action),
    externalId: typeof value.externalId === 'string' ? value.externalId : null,
    committed: value.committed === true,
    values: value.values,
  };
}

/** Every write up to and including a step. Its values are what the trace
 *  recorded, else what the stored record says it wrote. */
export function writesUpTo(steps: DebugStep[], at: number): WriteSoFar[] {
  const out: WriteSoFar[] = [];
  for (let i = 0; i <= at && i < steps.length; i += 1) {
    const place = steps[i].place;
    if (place === null) continue;
    for (const entry of steps[i].entries) {
      if (entry.kind !== 'write' || !isWriteOutcome(entry.outcome)) continue;
      const record = writeRecordOf(entry.record);
      const recorded = recordedValueOf(entry.values);
      out.push({
        step: i,
        file: place.file,
        line: place.line,
        outcome: entry.outcome,
        values: recorded ?? (record !== null ? { value: record.values } : null),
        record,
      });
    }
  }
  return out;
}

const SHORT = 48;

/** A value in a few words, for the end of a code line. */
export function shortValue(value: ShownValue): string {
  if (value === null) return 'values not kept';
  if (isLeftOut(value)) return VALUE_LIMIT_RAN_OUT;
  if (value.unrecorded !== undefined) return value.unrecorded;
  const json = typeof value.value === 'string' ? JSON.stringify(value.value) : JSON.stringify(value.value) ?? 'null';
  return json.length > SHORT ? `${json.slice(0, SHORT - 1)}…` : json;
}

function inlineOf(step: DebugStep): string | null {
  if (step.sets.length > 0) return step.sets.map((set) => `${set.name} = ${shortValue(set.value)}`).join(', ');
  switch (step.kind) {
    case 'condition':
      return step.outcome === true ? 'true' : 'false';
    case 'write':
      return typeof step.outcome === 'string' ? step.outcome.replace('_', ' ') : null;
    case 'wait':
      return 'waited';
    case 'failure':
      return 'failed';
    case 'skipped':
      return step.title.toLowerCase();
    case 'start':
    case 'value':
    case 'call':
    case 'walk':
    case 'ai':
    case 'read':
    case 'statement':
      return null;
  }
}

/** The lines of one file that ran up to a step: each with the last step on it
 *  so far and the words shown at the line's end. */
export function linesRan(steps: DebugStep[], at: number, file: string): Map<number, { step: number; inline: string | null }> {
  const lines = new Map<number, { step: number; inline: string | null }>();
  for (let i = 0; i <= at && i < steps.length; i += 1) {
    const place = steps[i].place;
    if (place === null || place.file !== file) continue;
    lines.set(place.line, { step: i, inline: inlineOf(steps[i]) ?? lines.get(place.line)?.inline ?? null });
  }
  return lines;
}
