// A run's trace, segment by segment, with the values it kept joined back. Only
// the run page and MCP `inspectRun` read `run_step_values`: every other reader
// of a run's `steps` sees the places alone.

import type { TriggerRunId } from '../../generated/kysely/automations/TriggerRun';
import type { RunStepValuesValuesKey } from '../../generated/kysely/automations/RunStepValues';
import { getAutomationsQb } from '../../lib/kysely';
import { parseTriggerRunSteps } from '../translation_graph/runs/trigger_run_read';
import { joinValues } from './split';

export interface TraceSegment {
  /** The segment's key in `run_step_values`; null when the run did not
   *  record values, or recorded before step recording. */
  valuesKey: string | null;
  entries: unknown[];
  /** Whether the values the segment recorded are still kept. False when it
   *  recorded none, or the sweep has deleted them. */
  valuesKept: boolean;
  /** The segment's stored write records, in the order its trace's
   *  `writeIndex` counts. */
  writes: unknown[];
}

function keyOf(step: unknown): string | null {
  if (typeof step !== 'object' || step === null || !('valuesKey' in step)) return null;
  return typeof step.valuesKey === 'string' ? step.valuesKey : null;
}

export async function traceOfRun(input: { teamId: string; runId: string }): Promise<{ segments: TraceSegment[] }> {
  const row = await getAutomationsQb(['trigger_run'])
    .selectFrom('trigger_run')
    .where('id', '=', input.runId as TriggerRunId)
    .where('team_id', '=', input.teamId)
    .select(['steps'])
    .executeTakeFirst();
  if (row === undefined) return { segments: [] };
  return { segments: await segmentsOf({ runId: input.runId, steps: row.steps }) };
}

/** The segments of a run's `steps` already read, with their values joined. */
export async function segmentsOf(input: { runId: string; steps: unknown }): Promise<TraceSegment[]> {
  const steps = parseTriggerRunSteps(input.steps);
  const keys = [...new Set(steps.map(keyOf).filter((key): key is string => key !== null))];
  const kept = new Map<string, unknown[]>();
  if (keys.length > 0) {
    const rows = await getAutomationsQb(['run_step_values'])
      .selectFrom('run_step_values')
      .where('run_id', '=', input.runId as TriggerRunId)
      .where('values_key', 'in', keys as RunStepValuesValuesKey[])
      .select(['values_key', 'values'])
      .execute();
    for (const valuesRow of rows) {
      if (Array.isArray(valuesRow.values)) kept.set(valuesRow.values_key, valuesRow.values);
    }
  }
  // A key's row holds its steps' values in step order: each step takes its
  // trace's length from where the last one stopped.
  const consumed = new Map<string, number>();
  const segments: TraceSegment[] = [];
  for (const step of steps) {
    const trace = step.diagnostics?.trace;
    if (!Array.isArray(trace)) continue;
    const key = keyOf(step);
    const values = key === null ? undefined : kept.get(key);
    const from = key === null ? 0 : consumed.get(key) ?? 0;
    if (key !== null) consumed.set(key, from + trace.length);
    segments.push({
      valuesKey: key,
      entries: joinValues(trace, values === undefined ? null : values.slice(from, from + trace.length)),
      valuesKept: values !== undefined,
      writes: Array.isArray(step.appliedActionPlans) ? step.appliedActionPlans : [],
    });
  }
  return segments;
}
