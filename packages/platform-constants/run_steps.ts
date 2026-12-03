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

/** The graph the run built that a write went into: the binding its path
 *  starts from, and the edges the path walks from it (none for a landing
 *  written in place). Present only on a write into the run's own graph. */
export interface WriteInto {
  name: string;
  path: string[];
}

/** A write as the debugger words it: one into the run's own graph reached no
 *  system by design, so it was `written`, never "not landed". */
export type WriteShown = WriteOutcome | 'written';

export function writeShown(outcome: WriteOutcome, into: WriteInto | null): WriteShown {
  return into !== null && outcome === 'not_landed' ? 'written' : outcome;
}

function intoOf(entry: Record<string, unknown> | undefined): WriteInto | null {
  const into = entry?.into;
  if (!isObject(into) || typeof into.name !== 'string' || !Array.isArray(into.path)) return null;
  const path = into.path.filter((edge): edge is string => typeof edge === 'string');
  return path.length === into.path.length ? { name: into.name, path } : null;
}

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
  /** Iterations a walk or a collection built-in ran without the trace
   *  following them; `of` is the address its members sit under. */
  skipped?: { from: number; to: number; of: string };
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
export const VALUE_LIMIT_RAN_OUT = "the run's value limit ran out before this step";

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
      const into = intoOf(write);
      const outcome = isWriteOutcome(write?.outcome) ? writeShown(write.outcome, into).replace('_', ' ') : '';
      if (into !== null) return `Writes into ${into.name}`;
      const target = isObject(write?.record) ? text(write?.record.target) : '';
      // `slack:message` → `message`: the panel beside it names the record in full.
      const record = target.includes(':') ? target.slice(target.indexOf(':') + 1) : target;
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
  // Walks and collection built-ins whose iterations past the cap were not
  // recorded: one `skipped` step goes in where the trace leaves them. `of` is
  // the address their members sit under.
  const walks: Array<{ address: string; of: string; place: TracePlace; from: number; to: number }> = [];
  const leaveWalks = (nextAddress: string | null) => {
    while (walks.length > 0) {
      const walk = walks[walks.length - 1];
      if (nextAddress !== null && nextAddress.startsWith(`${walk.of}.`)) return;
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
        skipped: { from: walk.from, to: walk.to, of: walk.of },
      });
    }
  };
  const close = () => {
    if (open === null) return;
    const step = finish(open, refused);
    steps.push(step);
    for (const block of open.entries.filter((entry) => entry.kind === 'block')) {
      if (typeof block.recorded === 'number' && typeof block.positions === 'number' && block.recorded < block.positions) {
        walks.push({
          address: open.address,
          of: typeof block.address === 'string' ? block.address : open.address,
          place: open.place,
          from: block.recorded + 1,
          to: block.positions,
        });
      }
    }
    open = null;
  };
  for (const raw of input.trace) {
    if (!isObject(raw)) continue;
    const place = placeOf(raw);
    const traced = typeof raw.address === 'string' ? raw.address : null;
    // A collection built-in's `block` sits at the call's own address
    // (`s1.c0`), a walk's at its statement's. The built-in is part of its
    // statement's step, as a walk is, not a call's body of its own.
    const address = traced !== null && raw.kind === 'block' ? statementOfBlock(traced) : traced;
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

/** The statement a block at `address` belongs to: a collection built-in's
 *  address ends in the call (`s1.c0`), a walk's is its statement's. */
function statementOfBlock(address: string): string {
  return address.replace(/(^|\.)c\d+$/, '');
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

/** The step whose `call` opened `frame`, at or before `at`. `args` is null
 *  where the call recorded none (below `values`, or past the value budget). */
function callerOf(
  steps: DebugStep[],
  frame: string,
  at: number,
): { step: number; callee: string; args: Record<string, unknown> | null } | null {
  for (let i = Math.min(at, steps.length - 1); i >= 0; i -= 1) {
    const call = steps[i].entries.find((entry) => entry.kind === 'call' && entry.frame === frame);
    if (call !== undefined) return { step: i, callee: text(call.callee), args: isObject(call.args) ? call.args : null };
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

/** A name in scope at a step. `note` says what the shown value cannot show. */
export interface ScopeEntry {
  name: string;
  value: ShownValue;
  fresh: boolean;
  note?: string;
}

/** What a graph the run built says when writes into it are missing from it. */
export const SOME_WRITES_NOT_SHOWN = 'some writes into it are not shown here';

/** A name as the scope holds it while replaying the steps. `from` names the
 *  binding (the step that set it, or the call that passed it), and `own`
 *  says `value` is this replay's copy, safe to write into. */
interface Held {
  value: ShownValue;
  fresh: boolean;
  from: string;
  own: boolean;
  /** Addresses of the writes rebuilt into it, for a walk that skipped passes. */
  written: string[];
  stale: boolean;
  /** Iterations not recorded of a walk or collection built-in that wrote into
   *  it, as "21 to 25". */
  notRecorded: string[];
}

/** The names in scope in the current step's frame, as of that step: the
 *  call's arguments (the fired function's too), then every name the frame
 *  set so far, a walk's alias only within its iteration. A graph the run
 *  built shows what it holds as of the step: the record each write put into
 *  it (`rebuildWrite`). `fresh` marks what the current step set or wrote. */
export function scopeAt(steps: DebugStep[], at: number): ScopeEntry[] {
  const current = steps[at];
  if (current === undefined) return [];
  const scope = new Map<string, Held>();
  const caller = callerOf(steps, current.frame, at);
  if (caller !== null) {
    for (const [name, value] of Object.entries(caller.args ?? {})) {
      scope.set(name, { value: recordedValueOf(value), fresh: false, from: `call ${caller.step}`, own: false, written: [], stale: false, notRecorded: [] });
    }
  }
  const replay: Replay = { steps, frame: current.frame, at, scope, landings: new Map() };
  for (let i = caller?.step ?? 0; i <= at; i += 1) {
    const step = steps[i];
    // A write comes before the name its statement binds (`h = write …`), and
    // can be in a call the frame made (a function filling a graph it captured).
    for (const entry of step.entries) if (entry.kind === 'write') rebuildWrite(replay, i, entry);
    if (step.kind === 'skipped') skippedPasses(replay, step);
    if (step.frame !== current.frame) continue;
    if (isIterationBinding(step.address) && !isWithin(current.address, step.address)) continue;
    for (const set of step.sets) {
      scope.set(set.name, { value: set.value, fresh: i === at, from: `${i} ${set.name}`, own: false, written: [], stale: false, notRecorded: [] });
    }
  }
  return [...scope].map(([name, held]) => {
    const note = noteOf(held);
    return { name, value: held.value, fresh: held.fresh, ...(note !== null ? { note } : {}) };
  });
}

/** Said when the writes missing are only those of iterations the trace did
 *  not follow, and which they are; else the general note. */
function noteOf(held: Held): string | null {
  if (held.stale) return SOME_WRITES_NOT_SHOWN;
  if (held.notRecorded.length === 0) return null;
  return `${SOME_WRITES_NOT_SHOWN} (iterations ${held.notRecorded.join('; ')} not recorded)`;
}

// Rebuilding a graph the run built, from the writes into it. A write into the
// run's own graph names it (`into`: the binding its path starts from and the
// edges it walks); its stored record says whether it made a landing
// (`create`), merged into one (`update`) or changed nothing (`noop`), and
// holds the fields it wrote. Only what that makes exact is shown: anything
// else leaves the graph as it was and says some writes are not shown.

/** A record found in a list of a shown graph: the record itself, the graph
 *  that holds it, and where in the graph it is. */
interface Landing {
  object: Record<string, unknown>;
  held: Held;
  path: Array<string | number>;
}

interface Replay {
  steps: DebugStep[];
  frame: string;
  at: number;
  scope: Map<string, Held>;
  /** Each binding of a landing already found in a shown graph, by `from`. */
  landings: Map<string, Landing>;
}

/** A deep copy of plain data, which is all a trace holds. */
function copyOf(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, i) => sameJson(item, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => key in b && sameJson(a[key], b[key]));
}

/** A record held whole: its value is an object of fields and edges. */
function wholeRecord(value: ShownValue): RecordedValue | null {
  return value !== null && !isLeftOut(value) && value.unrecorded === undefined && isObject(value.value) ? value : null;
}

/** The record a name holds, as this replay's own copy to write into; null
 *  where nothing whole was recorded (values off, refused, unrecorded). */
function ownRecord(held: Held): { recorded: RecordedValue; fields: Record<string, unknown> } | null {
  if (wholeRecord(held.value) === null) return null;
  if (!held.own) {
    held.value = recordedValueOf(copyOf(held.value));
    held.own = true;
  }
  const recorded = wholeRecord(held.value);
  return recorded !== null && isObject(recorded.value) ? { recorded, fields: recorded.value } : null;
}

/** The fields a write put, and the cuts the trace made in them: its stored
 *  record's (never cut) where the page joined one, else what the trace
 *  recorded. */
function writtenFields(entry: Record<string, unknown>): { fields: Record<string, unknown>; cuts: NonNullable<RecordedValue['cuts']> } | null {
  const record = writeRecordOf(entry.record);
  if (record !== null) return { fields: record.values, cuts: [] };
  const recorded = wholeRecord(recordedValueOf(entry.values));
  return recorded !== null && isObject(recorded.value) ? { fields: recorded.value, cuts: recorded.cuts ?? [] } : null;
}

/** A fresh copy of a write's fields, to put into a shown graph. */
function fieldsCopy(fields: Record<string, unknown>): Record<string, unknown> {
  const copy = copyOf(fields);
  return isObject(copy) ? copy : {};
}

/** A write that changed nothing in the graph: its record says so. */
function changedNothing(entry: Record<string, unknown>): boolean {
  const action = writeRecordOf(entry.record)?.action;
  return action === 'noop' || action === 'match';
}

/** `edge` as one step of a JSON pointer. */
function pointerStep(key: string | number): string {
  return `/${String(key).replace(/~/g, '~0').replace(/\//g, '~1')}`;
}

/** Whether a frame the write ran in, below the current one, binds `name`
 *  itself (then the write's `name` is that binding, not the current
 *  frame's), or cannot say: its call kept no arguments. */
function rebinds(replay: Replay, input: { frame: string; name: string; write: number }): 'yes' | 'no' | 'unknown' {
  const call = callerOf(replay.steps, input.frame, input.write);
  if (call !== null && call.args === null) return 'unknown';
  if (call !== null && call.args !== null && input.name in call.args) return 'yes';
  const writeAddress = replay.steps[input.write].address;
  for (let j = call?.step ?? 0; j < input.write; j += 1) {
    const step = replay.steps[j];
    if (step.frame !== input.frame || !step.sets.some((set) => set.name === input.name)) continue;
    if (!isIterationBinding(step.address) || isWithin(writeAddress, step.address)) return 'yes';
  }
  return 'no';
}

/** The current frame's binding of `name` that a write at step `write` went
 *  into. `other` when the name there is another binding: a frame between them
 *  binds it, or a walk's alias of that name holds the write. A function's
 *  write names what it captured (run-trace.md), so one run in a call below
 *  the current frame captured it from here unless a frame between rebinds
 *  the name; `unknown` when a frame between cannot say. */
function heldFor(replay: Replay, input: { name: string; write: number }): Held | 'other' | 'unknown' {
  const held = replay.scope.get(input.name);
  const writeAddress = replay.steps[input.write].address;
  const frames = framesOf(writeAddress);
  const here = frames.indexOf(replay.frame);
  if (held === undefined || here === -1) return 'other';
  for (const frame of frames.slice(here + 1)) {
    const rebound = rebinds(replay, { frame, name: input.name, write: input.write });
    if (rebound !== 'no') return rebound === 'yes' ? 'other' : 'unknown';
  }
  for (let j = 0; j < input.write; j += 1) {
    const step = replay.steps[j];
    if (step.frame !== replay.frame || !isIterationBinding(step.address) || !isWithin(writeAddress, step.address)) continue;
    if (step.sets.some((set) => set.name === input.name)) return 'other';
  }
  return held;
}

function rebuildWrite(replay: Replay, step: number, entry: Record<string, unknown>): void {
  const into = intoOf(entry);
  if (into === null) return;
  if (into.path.length === 0) return rebuildInPlace(replay, { step, entry, name: into.name });
  const held = heldFor(replay, { name: into.name, write: step });
  if (held === 'other') return;
  if (held === 'unknown') {
    const shown = replay.scope.get(into.name);
    if (shown !== undefined) shown.stale = true;
    return;
  }
  if (changedNothing(entry)) return;
  const graph = ownRecord(held);
  if (graph === null) return;
  const fields = writtenFields(entry);
  const edge = into.path[0];
  const list = graph.fields[edge];
  // The engine names one edge (a linked write walks exactly one); a longer
  // path's landing at each hop is not on the trace. A merge into a landing
  // (`update`, by `unique by`) does not say which. A record recorded without
  // its edges (it reaches itself, or a field shares the edge's name) has no
  // list to add to. Each leaves the graph as it was.
  const single = into.path.length === 1 && writeRecordOf(entry.record)?.action === 'create' && fields !== null;
  const address = replay.steps[step].address;
  // The name may be an alias of a landing in another shown graph
  // (`c = g.companies[0]`), which the write changed as well.
  const binding = bindingAt(replay, { name: into.name, write: step });
  const landing = binding === null ? null : findLanding(replay, { binding, exclude: held });
  if (single && fields !== null && Array.isArray(list)) {
    appendToList({ recorded: graph.recorded, container: graph.fields, base: '', edge, fields });
    held.written.push(address);
    if (step === replay.at) held.fresh = true;
  } else {
    held.stale = true;
  }
  if (landing === null) return;
  const shown = ownRecord(landing.held);
  if (single && fields !== null && shown !== null && Array.isArray(landing.object[edge])) {
    appendToList({ recorded: shown.recorded, container: landing.object, base: landing.path.map(pointerStep).join(''), edge, fields });
    landing.held.written.push(address);
    if (step === replay.at) landing.held.fresh = true;
  } else {
    landing.held.stale = true;
  }
}

/** Puts a write's record at the end of the list on `edge` in `container`, a
 *  record at `base` in the graph `recorded` shows. */
function appendToList(input: {
  recorded: RecordedValue;
  container: Record<string, unknown>;
  base: string;
  edge: string;
  fields: NonNullable<ReturnType<typeof writtenFields>>;
}): void {
  const { recorded, container, base, edge, fields } = input;
  const list = container[edge];
  if (!Array.isArray(list)) return;
  const at = `${base}${pointerStep(edge)}`;
  const cut = recorded.cuts?.find((c) => c.at === at);
  if (cut !== undefined && 'items' in cut) {
    // The list was cut to its first items: the new landing is past them.
    cut.items += 1;
    return;
  }
  const place = `${at}${pointerStep(list.length)}`;
  list.push(fieldsCopy(fields.fields));
  if (fields.cuts.length > 0) {
    recorded.cuts = [...(recorded.cuts ?? []), ...fields.cuts.map((c) => ({ ...c, at: `${place}${c.at}` }))];
  }
}

/** The binding of `name` a write at step `write` reads: the latest the write's
 *  frame set before it (a walk's alias only within its iteration), else its
 *  call's argument, else the same in each frame outside it. */
function bindingAt(replay: Replay, input: { name: string; write: number }): { from: string; value: ShownValue } | null {
  const writeAddress = replay.steps[input.write].address;
  const frames = framesOf(writeAddress);
  for (let f = frames.length - 1; f >= 0; f -= 1) {
    const frame = frames[f];
    const call = callerOf(replay.steps, frame, input.write);
    for (let j = input.write - 1; j >= (call?.step ?? 0); j -= 1) {
      const step = replay.steps[j];
      if (step.frame !== frame || (isIterationBinding(step.address) && !isWithin(writeAddress, step.address))) continue;
      const set = step.sets.find((s) => s.name === input.name);
      if (set !== undefined) return { from: `${j} ${input.name}`, value: set.value };
    }
    if (call !== null && call.args !== null && input.name in call.args) {
      return { from: `call ${call.step}`, value: recordedValueOf(call.args[input.name]) };
    }
  }
  return null;
}

/** Each record held in a list inside a shown graph that equals `record`. */
function landingsLike(replay: Replay, record: Record<string, unknown>): Array<{ held: Held; path: Array<string | number> }> {
  const found: Array<{ held: Held; path: Array<string | number> }> = [];
  const visit = (held: Held, value: unknown, path: Array<string | number>, inList: boolean) => {
    if (inList && isObject(value) && sameJson(value, record)) found.push({ held, path });
    if (Array.isArray(value)) value.forEach((item, i) => visit(held, item, [...path, i], true));
    else if (isObject(value)) for (const [key, item] of Object.entries(value)) visit(held, item, [...path, key], false);
  };
  for (const held of replay.scope.values()) {
    const record = wholeRecord(held.value);
    if (record !== null) visit(held, record.value, [], false);
  }
  return found;
}

function reach(value: unknown, path: Array<string | number>): unknown {
  let here = value;
  for (const key of path) {
    if (Array.isArray(here) && typeof key === 'number') here = here[key];
    else if (isObject(here) && typeof key === 'string') here = here[key];
    else return undefined;
  }
  return here;
}

/** The landing a binding held, as the one record in a shown graph's lists
 *  equal to it; null (and every graph holding a lookalike noted) where there
 *  is none or more than one. Once found, later writes through the binding
 *  reach it however it changed. */
function findLanding(replay: Replay, input: { binding: { from: string; value: ShownValue }; exclude: Held | undefined }): Landing | null {
  const cached = replay.landings.get(input.binding.from);
  if (cached !== undefined) return cached;
  const bound = wholeRecord(input.binding.value);
  if (bound === null || !isObject(bound.value)) return null;
  const like = landingsLike(replay, bound.value).filter((found) => found.held !== input.exclude);
  if (like.length !== 1) {
    for (const found of like) found.held.stale = true;
    return null;
  }
  const graph = ownRecord(like[0].held);
  const reached = graph === null ? undefined : reach(graph.fields, like[0].path);
  if (!isObject(reached)) return null;
  const landing = { object: reached, held: like[0].held, path: like[0].path };
  replay.landings.set(input.binding.from, landing);
  return landing;
}

/**
 * `write h { … }`: a landing on a graph the run built, updated in place. Its
 * written fields are merged into the landing where a shown graph holds it,
 * into `h` where `h` is in scope as that binding, and into any other name in
 * scope an earlier write through it found bound to the same landing. The
 * landing is found by what `h` held when bound: the one record in a shown
 * graph's lists equal to it. None, or more than one, and no graph changes
 * (never a guess); once found, later writes through the same binding reach
 * it however it changed.
 */
function rebuildInPlace(replay: Replay, input: { step: number; entry: Record<string, unknown>; name: string }): void {
  if (changedNothing(input.entry)) return;
  const fields = writtenFields(input.entry);
  const binding = bindingAt(replay, { name: input.name, write: input.step });
  if (fields === null || binding === null) return;
  const address = replay.steps[input.step].address;
  const own = replay.scope.get(input.name);
  if (own !== undefined && own.from === binding.from) {
    const record = ownRecord(own);
    if (record !== null) Object.assign(record.fields, fieldsCopy(fields.fields));
    own.written.push(address);
    if (input.step === replay.at) own.fresh = true;
  }
  const found = findLanding(replay, { binding, exclude: own });
  if (found === null) return;
  const landing = found.object;
  found.held.written.push(address);
  Object.assign(landing, fieldsCopy(fields.fields));
  for (const held of replay.scope.values()) {
    if (held === own) continue;
    // Another name bound to this landing, found by an earlier write through it.
    if (replay.landings.get(held.from)?.object === landing) {
      const record = ownRecord(held);
      if (record !== null) Object.assign(record.fields, fieldsCopy(fields.fields));
      held.written.push(address);
      if (input.step === replay.at) held.fresh = true;
      continue;
    }
    const record = wholeRecord(held.value);
    if (input.step === replay.at && held.own && record !== null && contains(record.value, landing)) held.fresh = true;
  }
}

function contains(value: unknown, target: unknown): boolean {
  if (value === target) return true;
  if (Array.isArray(value)) return value.some((item) => contains(item, target));
  return isObject(value) && Object.values(value).some((item) => contains(item, target));
}

/** A walk that recorded only its first passes: a graph its recorded passes
 *  wrote into had more written by the passes after them. */
function skippedPasses(replay: Replay, step: DebugStep): void {
  if (step.skipped === undefined) return;
  const { from, to, of } = step.skipped;
  for (const held of replay.scope.values()) {
    if (held.written.some((address) => isWithin(address, of))) held.notRecorded.push(`${plural(from)} to ${plural(to)}`);
  }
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
  /** The run's own graph it went into; null for a write to a system. */
  into: WriteInto | null;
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
        into: intoOf(entry),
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
      return isWriteOutcome(step.outcome) ? writeShown(step.outcome, intoOf(step.entries.find((entry) => entry.kind === 'write'))).replace('_', ' ') : null;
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
