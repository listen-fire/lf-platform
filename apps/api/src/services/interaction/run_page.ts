// One query for a run's page. A run whose trace was recorded opens as a
// debugger: its header, the files it ran (looked up by the hash the trace
// names each with), and its placed trace with the values it kept joined back.
// A run recorded before step recording, or by an engine that took no recording
// option, opens as a plain summary of what it stored.
//
// With values off the page still shows the incoming event and the written
// records (Henry, 2026-12-01): the platform keeps both anyway, for re-run.
// Everything else the event or a connected system put on the trace stays out:
// the recorder never stored it.

import { valueDaysOf } from 'platform-constants/step_values';

import type { TriggerRunId } from '../../generated/kysely/automations/TriggerRun';
import { getAutomationsQb } from '../../lib/kysely';
import { readStepValues, type RecordingReason } from '../step_values/setting';
import { fileTexts, type RunFile } from '../step_values/file_texts';
import { segmentsOf, type TraceSegment } from '../step_values/trace_of_run';
import { appliedPlanToWrite, projectRunWrites, type MovementRunWrite } from '../translation_graph/movement/run_now';
import { describeExecutedVersion } from '../translation_graph/movement/version_store';
import { parseTriggerRunSteps } from '../translation_graph/runs/trigger_run_read';
import { runHistoryRowsFor, type RunHistoryRow } from './run_history';

export type { RunFile } from '../step_values/file_texts';

/** What happened to the values a run's steps saw. `lf`: the run ran in a
 *  cloud lf, which keeps none. */
export type ValuesState = 'kept' | 'off' | 'deleted' | 'lf';

/** A stored write record as the page shows it, joined to its `write` entry. */
export interface PageWrite {
  target: string;
  action: string;
  externalId: string | null;
  committed: boolean;
  values: Record<string, unknown>;
}

export type RunPage =
  | {
      kind: 'debugger';
      run: RunHistoryRow;
      ranVersion: number | null;
      firedFunction: string;
      values: ValuesState;
      /** The run's days (the team's, cut to 7 for a run that succeeded; any other run
       *  keeps the team's), for "deleted after N days". */
      valuesDays: number | null;
      /** The rule that chose the run's level; null on a run that names none. */
      recordingReason: RecordingReason | null;
      /** The incoming event's fields. */
      event: Record<string, unknown> | null;
      files: RunFile[];
      /** Placed entries, values joined, each `write` with its stored `record`. */
      trace: unknown[];
    }
  | {
      kind: 'summary';
      run: RunHistoryRow;
      ranVersion: number | null;
      event: Record<string, unknown> | null;
      trace: unknown[];
      writes: MovementRunWrite[];
      errors: string[];
    };

/** The entries a recorded trace keeps without a place: each segment's
 *  opening, a walk's count of what it recorded, and the values left out. */
const UNPLACED_KEPT: ReadonlySet<string> = new Set(['recording', 'block', 'values_left_out']);

/** The fired function's own call has no place and an empty frame; it carries
 *  the arguments the debugger's scope starts from. */
function isFiredCall(entry: Record<string, unknown>): boolean {
  return entry.kind === 'call' && entry.frame === '';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRecordingEntry(entry: unknown): entry is { kind: 'recording'; files: Array<{ file: string; path: string | null }> } {
  return isObject(entry) && entry.kind === 'recording' && Array.isArray(entry.files);
}

/** The incoming event's fields: the landing an arrival carries, else the
 *  payload a source sent. */
export function eventFieldsOf(payload: unknown): Record<string, unknown> | null {
  if (!isObject(payload)) return null;
  const arrival = payload.arrival;
  if (isObject(arrival) && isObject(arrival.landing) && isObject(arrival.landing.fields)) return arrival.landing.fields;
  return isObject(payload.payload) ? payload.payload : null;
}

function isTraceLevel(value: string | null): value is 'values' | 'places' | 'none' {
  return value === 'values' || value === 'places' || value === 'none';
}

function isRecordingReason(value: string | null): value is RecordingReason {
  return value === 'team_setting' || value === 'author_test';
}

function valuesStateOf(input: { host: string; level: string | null; segments: TraceSegment[] }): ValuesState {
  if (input.host === 'lf') return 'lf';
  if (!isTraceLevel(input.level) || input.level !== 'values') return 'off';
  const keyed = input.segments.filter((segment) => segment.valuesKey !== null);
  return keyed.length > 0 && keyed.every((segment) => segment.valuesKept) ? 'kept' : 'deleted';
}

/** A segment's placed entries, each `write` joined to the record it stored:
 *  its index counts within the segment's own writes. A segment whose values
 *  are no longer kept loses its `values_left_out` too: every value is gone,
 *  and the debugger must not blame the run's value budget for that. */
export function placedEntries(segment: TraceSegment, runDryRun: boolean): unknown[] {
  const out: unknown[] = [];
  for (const entry of segment.entries) {
    if (!isObject(entry)) continue;
    const kind = typeof entry.kind === 'string' ? entry.kind : '';
    if (entry.place === undefined && !UNPLACED_KEPT.has(kind) && !isFiredCall(entry)) continue;
    if (kind === 'values_left_out' && !segment.valuesKept) continue;
    if (kind === 'write' && typeof entry.writeIndex === 'number') {
      const plan = segment.writes[entry.writeIndex];
      if (isObject(plan)) {
        out.push({ ...entry, record: pageWrite(appliedPlanToWrite(plan, !runDryRun)) });
        continue;
      }
    }
    out.push(entry);
  }
  return out;
}

function pageWrite(write: MovementRunWrite): PageWrite {
  return {
    target: write.target,
    action: write.action,
    externalId: write.externalId ?? null,
    committed: write.committed,
    values: write.values,
  };
}

function firedFunctionOf(steps: unknown): string {
  for (const step of parseTriggerRunSteps(steps)) {
    if (typeof step.tgName === 'string' && step.tgName !== '') return step.tgName;
  }
  return 'the fired function';
}

/**
 * Whether every write the run landed only filled empty fields: each field a
 * landed `write` entry's record says it wrote was written in `fill` mode. A re-run of such a run changes
 * nothing those writes already set. False when the run landed nothing, or its
 * trace does not say how it wrote (a run from before step recording).
 */
export function landedWritesOnlyFill(steps: unknown): boolean {
  let landed = 0;
  for (const step of parseTriggerRunSteps(steps)) {
    const trace = step.diagnostics?.trace;
    if (!Array.isArray(trace)) continue;
    const plans = Array.isArray(step.appliedActionPlans) ? step.appliedActionPlans : [];
    for (const entry of trace) {
      if (!isObject(entry) || entry.kind !== 'write' || entry.outcome !== 'landed') continue;
      landed += 1;
      // A field written plainly has no mode: only the fields the record says it
      // wrote, each written in `fill` mode, make the write a fill.
      const plan = typeof entry.writeIndex === 'number' ? plans[entry.writeIndex] : undefined;
      if (!isObject(plan) || !isObject(plan.writtenValues)) return false;
      const modes = isObject(entry.modes) ? entry.modes : {};
      if (Object.keys(plan.writtenValues).some((field) => modes[field] !== 'fill')) return false;
    }
  }
  return landed > 0;
}

function errorMessages(errors: unknown): string[] {
  if (!Array.isArray(errors)) return [];
  return errors.flatMap((error) => (isObject(error) && typeof error.message === 'string' ? [error.message] : []));
}

/** The run's page, or null when there is no such run on the team. The caller
 *  has already decided the viewer may read the run's automation. */
export async function runPage(input: {
  teamId: string;
  runId: string;
  canRead(automationId: string): Promise<boolean>;
}): Promise<RunPage | null> {
  const row = await getAutomationsQb(['trigger_run'])
    .selectFrom('trigger_run')
    .where('id', '=', input.runId as TriggerRunId)
    .where('team_id', '=', input.teamId)
    .select(['host', 'trace_level', 'recording_reason', 'steps', 'errors', 'trigger_payload', 'movement_version_id', 'dry_run', 'started_at'])
    .executeTakeFirst();
  if (row === undefined) return null;
  const [run] = await runHistoryRowsFor(input.teamId, [input.runId]);
  if (run === undefined) return null;
  const ranVersion = (await describeExecutedVersion({ versionId: row.movement_version_id }))?.number ?? null;
  const segments = await segmentsOf({ runId: input.runId, steps: row.steps });
  const event = eventFieldsOf(row.trigger_payload);

  const recorded = segments.some((segment) => isRecordingEntry(segment.entries[0]));
  if (!recorded) {
    return {
      kind: 'summary',
      run,
      ranVersion,
      event,
      trace: segments.flatMap((segment) => segment.entries),
      writes: projectRunWrites(row.steps, row.dry_run).writes,
      errors: errorMessages(row.errors),
    };
  }

  const files = new Map<string, { file: string; path: string | null }>();
  for (const segment of segments) {
    for (const entry of segment.entries) {
      if (!isRecordingEntry(entry)) continue;
      for (const f of entry.files) if (!files.has(f.file)) files.set(f.file, { file: f.file, path: f.path });
    }
  }
  const values = valuesStateOf({ host: row.host, level: row.trace_level, segments });
  return {
    kind: 'debugger',
    run,
    ranVersion,
    firedFunction: firedFunctionOf(row.steps),
    values,
    valuesDays:
      values === 'deleted'
        ? valueDaysOf({ succeeded: run.outcome === 'succeeded', teamDays: (await readStepValues(input.teamId)).days })
        : null,
    recordingReason: isRecordingReason(row.recording_reason) ? row.recording_reason : null,
    event,
    files: await fileTexts({
      teamId: input.teamId,
      automationName: run.automationName,
      startedAt: row.started_at,
      files: [...files.values()],
      canRead: input.canRead,
    }),
    trace: segments.flatMap((segment) => placedEntries(segment, row.dry_run)),
  };
}
