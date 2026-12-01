// A real run for the step-values tests: a team, a library and an automation
// that imports it, fired through the platform's own dispatch on the real
// engine and the real DB. Only the two network seams a bare test DB cannot
// stand up are faked, as timer_resume.integration.test.ts fakes them: the
// catalog's live adapter introspection (the test file mocks
// `runCatalogSnapshotForTeam`) and adapter I/O (it mocks `resolveAdapter`).

import { randomUUID } from 'node:crypto';

// The dispatch first: a test that mocks the catalog must load the firing
// before the catalog's mock factory runs, or the firing binds a second mock.
import { dispatchTriggerByIdEvent } from '../../translation_graph/triggers/router';
import { resumeTimerHandler } from '../../movement_engine/timer_resume';

import { LANGUAGE_VERSION } from 'movement-lang';
import type { Adapter, RuntimeCapabilities } from 'movement-engine/public/adapter';
import { containerAssociation } from 'movement-engine/public/adapter';
import type { TriggerEvent } from 'movement-engine/public/inbound';
import { arrivalTriggerOf } from 'movement-engine/public/inbound';
import { META_RECORD_TYPE, makeStablePosition, positionData } from 'engine-contracts/catalog';

import type { TeamId } from '../../../generated/kysely/core/Team';
import type { TriggerId } from '../../../generated/kysely/automations/Trigger';
import type { MovementId } from '../../../generated/kysely/automations/Movement';
import { getAutomationsQb, getCoreQb } from '../../../lib/kysely';
import { seedTeamCredential } from '../../../test/harness/credentials';
import { testWorkContext } from '../../../test/harness/work';
import { MANUAL_ADAPTER_TYPE, invocationArrival } from '../../translation_graph/adapters/manual';
import { snapshotOverManifests, staticCatalogFromManifests } from '../../translation_graph/movement/catalog';
import { mintMovementVersionIfChanged } from '../../translation_graph/movement/version_store';
import { writeStepValues } from '../setting';

/** The library the automation imports. Line numbers matter: tests read them. */
export const LIBRARY = [
  'export function greet(name: <text>) {', //                      1
  '  line = "Welcome ${name}"', //                                  2
  '  return line', //                                               3
  '}', //                                                           4
  '', //                                                            5
  'export function check(name: <text>) {', //                       6
  '  if (name == "Vireo Robotics") {', //                           7
  '    fail("no plan for ${name}")', //                             8
  '  }', //                                                         9
  '  return name', //                                              10
  '}', //                                                          11
].join('\n');

/** Calls the library, takes a condition, writes, sleeps, writes again, and
 *  then asks the library to check the founder, which fails for one name. */
export const AUTOMATION = [
  'import { greet, check } from "helpers"', //                                1
  '', //                                                                      2
  'chat = connect `@lf/slack` using acme_slack', //                           3
  '', //                                                                      4
  'function go(run: <manual-[:Invocations]->>) {', //                         5
  '  line = greet(run.Text)', //                                              6
  '  if (line != "") {', //                                                   7
  '    write chat-[:messages]-> { channel: "#a", text: line }', //            8
  '  }', //                                                                   9
  '  await sleep(1m)', //                                                    10
  '  write chat-[:messages]-> { channel: "#b", text: "after ${run.Text}" }', // 11
  '  founder = check(run.Text)', //                                          12
  '}', //                                                                    13
  '', //                                                                     14
  'listen to manual-[:Invocations]-> fire go', //                            15
].join('\n');

function permissiveCaps(): RuntimeCapabilities {
  return { traversal: { incoming: true, edgeProperties: true }, resources: true };
}

export function catalogWith(files: Record<string, string>) {
  const base = staticCatalogFromManifests({ credentials: { acme_slack: { adapters: ['slack'] } } });
  const snapshot = snapshotOverManifests(base);
  return { ...snapshot, files: Object.fromEntries(Object.entries(files).map(([name, source]) => [name, { source }])) };
}

/** Walks every message the fake Slack holds (10,000 of them, in `slackFake({ messages })`), then writes once. */
export const WALK = [
  'chat = connect `@lf/slack` using acme_slack', //            1
  '', //                                                       2
  'function go(run: <manual-[:Invocations]->>) {', //          3
  '  chat-[m:messages]-> {', //                                4
  '    t = m.text', //                                         5
  '  }', //                                                    6
  '  write chat-[:messages]-> { channel: "#done", text: "walked" }', // 7
  '}', //                                                      8
  '', //                                                       9
  'listen to manual-[:Invocations]-> fire go', //             10
].join('\n');

/** Writes once per message it walks, from one line, filling empty fields only. */
export const ECHO = [
  'chat = connect `@lf/slack` using acme_slack', //                           1
  '', //                                                                      2
  'function go(run: <manual-[:Invocations]->>) {', //                         3
  '  chat-[m:messages]-> {', //                                               4
  '    write chat-[:messages]-> { channel ?: "#echo", text ?: m.text }', //   5
  '  }', //                                                                   6
  '}', //                                                                     7
  '', //                                                                      8
  'listen to manual-[:Invocations]-> fire go', //                             9
].join('\n');

/** A library whose function waits before it returns: a park inside a library frame. */
export const SLOW_LIBRARY = [
  'export function slow(name: <text>) {', //   1
  '  await sleep(1m)', //                        2
  '  return "slow ${name}"', //                  3
  '}', //                                        4
].join('\n');

/** Calls the slow library, then writes from two parallel arms. */
export const SLOW_AND_PARALLEL = [
  'import { slow } from "helpers"', //                                             1
  '', //                                                                           2
  'chat = connect `@lf/slack` using acme_slack', //                                3
  '', //                                                                           4
  'function go(run: <manual-[:Invocations]->>) {', //                              5
  '  said = slow(run.Text)', //                                                    6
  '  all(() => {', //                                                              7
  '    write chat-[:messages]-> { channel: "#p1", text: said }', //                8
  '  }, () => {', //                                                               9
  '    write chat-[:messages]-> { channel: "#p2", text: "two" }', //              10
  '  })', //                                                                      11
  '}', //                                                                         12
  '', //                                                                          13
  'listen to manual-[:Invocations]-> fire go', //                                 14
].join('\n');

/** A Slack that keeps what it was asked to write, and holds `messages` messages to walk. */
export function slackFake(options: { messages?: number } = {}): { adapter: Adapter; creates: Record<string, unknown>[] } {
  const creates: Record<string, unknown>[] = [];
  const adapter: Adapter = {
    adapterType: 'slack',
    supportedTriggers: [] as never[],
    runtimeCapabilities: () => permissiveCaps(),
    async listEntryPoints() {
      return [];
    },
    async describe() {
      return null;
    },
    async resolveEntity() {
      return { candidates: [] };
    },
    async getFieldValue({ position, fieldId }) {
      const data = positionData(position) as Record<string, unknown> | undefined;
      return data?.[fieldId];
    },
    async getRelated({ position, fieldId }) {
      if (position.recordType !== META_RECORD_TYPE || fieldId !== 'messages') return [];
      return Array.from({ length: options.messages ?? 0 }, (_, i) => ({
        position: makeStablePosition({ adapterType: 'slack', recordType: 'messages', recordId: `m-${i}`, data: { text: `message ${i}` } }),
      }));
    },
    async createRecord(input) {
      creates.push(input.fields);
      return { adapterType: 'slack', externalId: `msg-${creates.length}`, data: {} };
    },
    async updateRecord(input) {
      return { adapterType: 'slack', externalId: input.externalId, data: {}, association: containerAssociation(input) };
    },
    async deleteRecord() {
      return {};
    },
  };
  return { adapter, creates };
}

export async function seedTeam(input: { keepValues: boolean }): Promise<{ teamId: TeamId; credentialId: string }> {
  const teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: teamId, name: `step-values-${teamId.slice(0, 8)}` } as any)
    .execute();
  const credentialId = await seedTeamCredential(teamId);
  if (input.keepValues) await writeStepValues(teamId, { keep: true, days: 30, changedBy: null });
  return { teamId, credentialId };
}

/** A saved file with a shipped version, as the editor leaves one. */
export async function seedFile(teamId: TeamId, name: string, source: string): Promise<MovementId> {
  const movementId = randomUUID() as MovementId;
  await getAutomationsQb(['movement'])
    .insertInto('movement')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: movementId, team_id: teamId, name, source, language_version: LANGUAGE_VERSION } as any)
    .execute();
  await mintMovementVersionIfChanged({ teamId, movementId, source, languageVersion: LANGUAGE_VERSION });
  return movementId;
}

export async function seedAutomation(
  teamId: TeamId,
  input: { source: string; name: string; fired: string; library?: string },
): Promise<{ movementId: MovementId; triggerId: TriggerId; libraryId: MovementId | null }> {
  const libraryId = input.library !== undefined ? await seedFile(teamId, 'helpers', input.library) : null;
  const movementId = await seedFile(teamId, input.name, input.source);
  const triggerId = randomUUID() as TriggerId;
  await getAutomationsQb(['trigger'])
    .insertInto('trigger')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: triggerId, team_id: teamId, name: input.name, kind: 'manual', movement_id: movementId, fired_movement_name: input.fired } as any)
    .execute();
  return { movementId, triggerId, libraryId };
}

/**
 * The event a run fires on. `pressed` is a press of Run now, an author's test.
 * `listener` is the same arrival as a listener's delivery names it: the event
 * says which module delivered it, and only the manual unit's arrivals are a
 * person's press.
 */
export function eventOf(text: string, startedBy: 'pressed' | 'listener'): TriggerEvent {
  const arrival = invocationArrival({ firedAt: new Date().toISOString(), submissionId: randomUUID(), text });
  const event = arrivalTriggerOf({ pipelineInputId: 'trigger:test', adapterType: MANUAL_ADAPTER_TYPE, arrival, now: new Date() });
  return startedBy === 'pressed' ? event : { ...event, adapterType: 'slack' };
}

export async function fire(input: { teamId: TeamId; triggerId: TriggerId; event: TriggerEvent }): Promise<string> {
  await dispatchTriggerByIdEvent({ triggerId: input.triggerId, teamId: input.teamId, event: input.event });
  const run = await getAutomationsQb(['trigger_run'])
    .selectFrom('trigger_run')
    .where('team_id', '=', input.teamId)
    .where('trigger_id', '=', input.triggerId)
    .orderBy('started_at', 'desc')
    .select('id')
    .executeTakeFirstOrThrow();
  return run.id;
}

/** Wake a run parked on a timer now, as the wake driver would once it is due. */
export async function wake(runId: string): Promise<void> {
  await getAutomationsQb(['parked_run'])
    .updateTable('parked_run')
    .set({ wake_at: new Date(Date.now() - 60_000) })
    .where('run_id', '=', runId as never)
    .execute();
  await resumeTimerHandler.run({ runId }, testWorkContext());
}

export async function runRow(runId: string) {
  return getAutomationsQb(['trigger_run'])
    .selectFrom('trigger_run')
    .where('id', '=', runId as never)
    .select(['status', 'trace_level', 'recording_reason', 'steps', 'failure_reason'])
    .executeTakeFirstOrThrow();
}

/** Each segment's trace, in the order the run's steps hold them. */
export function segmentTraces(steps: unknown): unknown[][] {
  if (!Array.isArray(steps)) return [];
  return steps.flatMap((step) => {
    const diagnostics = (step as { diagnostics?: { trace?: unknown } }).diagnostics;
    return Array.isArray(diagnostics?.trace) ? [diagnostics.trace] : [];
  });
}
