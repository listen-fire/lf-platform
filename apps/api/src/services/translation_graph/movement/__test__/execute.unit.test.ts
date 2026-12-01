// The movement firing executor (./execute.ts) — the seams (runMovement,
// the team catalog, the recorder, the store) are mocked; what's REAL is
// the firing wiring and the failure containment. Covered:
//
//   1. runMovementFiring — a clean run records ONE trigger_run movement
//      step, per-field provenance riding on the result.
//   2. runMovementFiring — a thrown engine error records a FAILED step,
//      finishes the run, and returns the error AS A VALUE (dispatch
//      never sees a throw).
//   3. movementForTrigger — loads the trigger's movement row; null when
//      the row is gone.
//   4. shippedMovementForTrigger + the firing — what fires is the movement's
//      current version, never the row's live (draft) text; a movement with no
//      current version is `not_shipped`.

// Order-sensitive cycle guard (mirrors run_now.unit.test.ts).
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('engine-contracts/expression/schemas');

const recordStep = jest.fn();
const recordMovementStep = jest.fn();
const recordStepFailure = jest.fn();
const finish = jest.fn(async () => undefined);
const ensureStarted = jest.fn(async () => undefined);
const markParked = jest.fn(async () => undefined);
const beginLiveTrace = jest.fn();
const endLiveTrace = jest.fn();

const fixRecording = jest.fn(async () => undefined);
const noteFirstFiringLeaseLost = jest.fn(async () => undefined);
jest.mock('../../runs/trigger_run', () => ({
  noteFirstFiringLeaseLost: (...args: unknown[]) => noteFirstFiringLeaseLost(...(args as [])),
  TriggerRunRecorder: jest.fn(() => ({
    recordStep,
    recordMovementStep,
    recordStepFailure,
    finish,
    ensureStarted,
    markParked,
    beginLiveTrace,
    endLiveTrace,
    holdLease: jest.fn(),
    fixRecording,
    startOpsRun: jest.fn(async () => undefined),
    adoptOpsRun: jest.fn(async () => undefined),
    triggerRunId: 'run-1',
    firedAt: new Date('2026-06-15T09:00:00.000Z'),
    parkedOnEngine: 'rust',
  })),
}));

// The production engine host wires the DB, the adapter registry and the model
// clients; the engine is stubbed below, so the host it is handed is inert.
// The run's lease: always free here (a second process is the integration
// tests' business).
const takeRunLease = jest.fn(async () => ({ isLost: () => false, release: async () => {} }) as unknown);
jest.mock('../../../movement_engine/run_lease', () => ({
  ...jest.requireActual('../../../movement_engine/run_lease'),
  takeRunLease: () => takeRunLease(),
}));
jest.mock('../engine_host', () => ({
  productionEngineHost: jest.fn(() => ({})),
}));
// The run-failure settle hits the DB.
jest.mock('../../../interaction/run_failure', () => ({
  failRunAndCancelRequests: jest.fn(async () => undefined),
}));

// The run cost meter needs no stub: the firing opens one through the `CostMeter`
// seam (D8) and nothing registers a factory here, so it gets the unit's own
// `NoopCostMeter` — always affordable, touching no wallet.

// The LLM-usage context wrapper — pass-through (just run the firing).
jest.mock('../../../../lib/llm_usage', () => ({
  LlmUsageContext: jest.fn(() => ({
    runAsync: <T>(fn: () => Promise<T>) => fn(),
  })),
}));

// The engine is stubbed (its real import graph needs prisma + the adapter
// registry): the dispatch the firing runs through, and the run entry's
// `MovementRunFailed`, re-implemented to the same contract — a transparent
// carrier for the partial write ledger — so the firing's unwrapping is
// exercised for real. The class itself is the engine package's.
jest.mock('../../../movement_engine/dispatch/dispatch', () => ({
  runMovement: jest.fn(),
  resumeMovement: jest.fn(),
  // The front door's pin refusal is the real one: a pin this build does not
  // run never reaches the catalog.
  refuseHeldRun: jest.requireActual('../../../movement_engine/dispatch/engine_choice').refuseHeldRun,
  legacyRunRefusal: jest.requireActual('../../../movement_engine/dispatch/engine_choice').legacyRunRefusal,
}));
jest.mock('movement-engine/public/movement-engine', () => {
  class MovementRunFailed extends Error {
    constructor(
      cause: unknown,
      readonly partial: unknown,
    ) {
      super(cause instanceof Error ? cause.message : String(cause), { cause });
    }
  }
  return {
    MovementRunFailed,
    runFailureCause: (error: unknown) =>
      error instanceof MovementRunFailed ? error.cause : error,
  };
});

jest.mock('../catalog', () => ({
  runCatalogSnapshotForTeam: jest.fn(),
}));

// The team's step-values setting is a Postgres row; the run's start only
// needs its answer, so it is stubbed to the default (keep nothing).
jest.mock('../../../step_values/setting', () => ({
  ...jest.requireActual('../../../step_values/setting'),
  readStepValues: jest.fn(async () => ({ keep: false, days: 7, changedAt: null, changedBy: null })),
}));

// A carried version's run host: which version runs a pin is the real
// registry's answer; the segment it runs is stubbed (its own tests drive it).
jest.mock('../carried_run', () => ({
  carriedParksOf: jest.fn(() => ({})),
  resumeCarriedSegment: jest.fn(),
  carriedRunLaneOf: jest.requireActual('../carried_run').carriedRunLaneOf,
  runCarriedSegment: jest.fn(),
}));

jest.mock('../store', () => ({
  getMovementRow: jest.fn(),
}));

jest.mock('../version_store', () => ({
  ...jest.requireActual('../version_store'),
  loadPinnedVersion: jest.fn(),
}));

// The team-Context seam a background firing runs inside — pass-through here;
// it has its own test (./firing_context.unit.test.ts).
jest.mock('../firing_context', () => ({
  ...jest.requireActual('../firing_context'),
  withFiringContext: <T>(_firing: unknown, fn: () => Promise<T>) => fn(),
}));

// A library's standing is its own module's question (./library_standing); here only whether the run asks.
jest.mock('../library_refusal', () => ({ libraryRefusal: jest.fn(async () => undefined) }));

const sendSlackNotification = jest.fn(async () => undefined);
jest.mock('../../../../lib/slack', () => ({
  sendSlackNotification: (...args: unknown[]) => sendSlackNotification(...(args as [])),
}));

// Issue aggregation (layer 2) — a live failure records into its issue
// (which owns the transition-gated alerting); a clean live run resolves.
jest.mock('../issues', () => ({
  recordMovementFailureIssue: jest.fn(async () => 'new'),
  resolveMovementIssues: jest.fn(async () => undefined),
}));

import type { TriggerEvent } from 'movement-engine/public/inbound';
import type { TeamId } from '../../../../generated/kysely/core/Team';

import { LANGUAGE_VERSION } from 'movement-lang';
import { refusalOf, resumeRefusal, runRefusal } from '@listen-fire/language-versions';
import { SAME_LINE } from '../../../../test/language_lines';

import { RunLeaseLost } from '../../../movement_engine/run_lease';
import { movementForTrigger, resumeMovementFiring, runMovementFiring, shippedMovementForTrigger } from '../execute';

const { runMovement, resumeMovement } = jest.requireMock('../../../movement_engine/dispatch/dispatch') as {
  runMovement: jest.Mock;
  resumeMovement: jest.Mock;
};
const { MovementRunFailed } = jest.requireMock('movement-engine/public/movement-engine') as {
  MovementRunFailed: new (cause: unknown, partial: unknown) => Error;
};
const { runCatalogSnapshotForTeam } = jest.requireMock('../catalog') as {
  runCatalogSnapshotForTeam: jest.Mock;
};
const { getMovementRow } = jest.requireMock('../store') as {
  getMovementRow: jest.Mock;
};
const { loadPinnedVersion } = jest.requireMock('../version_store') as {
  loadPinnedVersion: jest.Mock;
};
const { libraryRefusal } = jest.requireMock('../library_refusal') as { libraryRefusal: jest.Mock };
const { TriggerRunRecorder } = jest.requireMock('../../runs/trigger_run') as {
  TriggerRunRecorder: jest.Mock;
};

const TEAM = 'team-1' as TeamId;

const CLEAN_SOURCE = `import { email, attio } from adapters
import { acme_main } from credentials

inbox = email()
crm   = attio(credentials: acme_main)

movement intake(m: <inbox-[:message]->>) {
  write crm-[:companies]-> { name: m.\`subject\` }
}

listen to inbox { key: "intake" } fire intake
`;

const movementRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'mov-1',
  teamId: TEAM,
  name: 'intake_file',
  source: CLEAN_SOURCE,
  description: '',
  triggerId: null,
  currentVersionId: 'mv-1',
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

/** The movement as it fires: its row, and the version it shipped. The row's
 *  live text is a draft that must never run. */
const shippedMovement = (versionOverrides: Record<string, unknown> = {}) => ({
  row: movementRow({ source: 'movement half_written(' }),
  version: { id: 'mv-1', source: CLEAN_SOURCE, languageVersion: LANGUAGE_VERSION, ...versionOverrides },
});

const event: TriggerEvent = {
  pipelineInputId: 'trigger:t-1',
  adapterType: 'email',
  triggerType: 'webhook',
  payload: { subject: 'hi' },
};

const teamCatalog = {
  snapshot: { fake: true },
  credentialIds: {},
  notes: [],
};

beforeEach(() => {
  jest.clearAllMocks();
  runCatalogSnapshotForTeam.mockResolvedValue(teamCatalog);
});

describe('runMovementFiring', () => {
  it('records one movement step from MovementRunResult', async () => {
    const runResult = {
      movementName: 'intake',
      writes: [
        {
          bindingName: 'co',
          adapterType: 'attio',
          recordType: 'attio:companies',
          created: true,
          externalId: 'ext-1',
          writtenValues: { name: 'hi' },
          provenance: {
            name: [
              { kind: 'source_field', instance: 'inbox', adapterType: 'email', field: 'subject' },
            ],
          },
        },
      ],
      extractionSites: {},
    };
    runMovement.mockResolvedValue(runResult);

    const outcome = await runMovementFiring({
      door: { kind: 'listen' },
      teamId: TEAM,
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement() as never,
      event,
      recordingTriggerType: 'webhook',
    });

    // The catalog is built for the SAVED source and the run gets the
    // movement the listen fires (name convention). Natural-name → internal-id
    // translation is the engine's adapter-layer concern now — no map rides
    // the runMovement input.
    // The SHIPPED text, never the row's draft, with its imports' shipped text.
    expect(runCatalogSnapshotForTeam).toHaveBeenCalledWith(TEAM, {
      audience: { for: 'run' },
      source: CLEAN_SOURCE,
      languageVersion: LANGUAGE_VERSION,
      imports: 'shipped',
    });
    expect(runMovement).toHaveBeenCalledWith(
      expect.objectContaining({
        source: CLEAN_SOURCE,
        movementName: 'intake',
        // Naming the trigger it fired through, so `@user_*` resolves against
        // it as the run's own identity does.
        event: { ...event, triggerEntryId: 't-1' },
        teamId: TEAM,
      }),
    );
    expect(TriggerRunRecorder).toHaveBeenCalledWith(
      // The run pins the movement's current version (P11) — the recorder
      // carries it onto the trigger_run.
      expect.objectContaining({
        triggerId: 't-1',
        triggerType: 'webhook',
        movementVersionId: 'mv-1',
      }),
    );
    expect(recordMovementStep).toHaveBeenCalledWith({
      movementId: 'mov-1',
      movementName: 'intake',
      sourceAdapterType: 'email',
      result: runResult,
    });
    expect(fixRecording).toHaveBeenCalledWith({ level: 'places', reason: 'team_setting' });
    expect(finish).toHaveBeenCalledTimes(1);
    expect(outcome).toEqual({ result: runResult });
  });

  it('a first firing that cannot take its run lease fails, recorded, rather than staying running', async () => {
    takeRunLease.mockResolvedValueOnce(null);

    const outcome = await runMovementFiring({
      door: { kind: 'listen' },
      teamId: TEAM,
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement() as never,
      event,
      recordingTriggerType: 'webhook',
    });

    expect(runMovement).not.toHaveBeenCalled();
    expect(recordStepFailure).toHaveBeenCalledWith(
      expect.objectContaining({ message: expect.stringContaining('could not take its run lease') }),
    );
    expect(finish).toHaveBeenCalledTimes(1);
    expect(outcome.error).toContain('could not take its run lease');
  });

  it('a firing whose lease is lost stops without recording or settling anything', async () => {
    runMovement.mockRejectedValue(new RunLeaseLost('run-1' as never));

    const outcome = await runMovementFiring({
      door: { kind: 'listen' },
      teamId: TEAM,
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement() as never,
      event,
      recordingTriggerType: 'webhook',
    });

    expect(outcome).toEqual({
      result: null,
      error: 'run lease lost; another instance may hold the run',
      leaseLost: true,
    });
    expect(recordStepFailure).not.toHaveBeenCalled();
    expect(finish).not.toHaveBeenCalled();
    // The row says why, for the orphan sweep that settles it.
    expect(noteFirstFiringLeaseLost).toHaveBeenCalledWith('run-1');
  });

  it('a firing whose lease lapsed during its last statement returns normally and still settles nothing', async () => {
    // The engine had no boundary left to stop at: it returned as if all went well.
    runMovement.mockResolvedValue({ movementName: 'intake', writes: [], extractionSites: {}, trace: [] });
    takeRunLease.mockResolvedValueOnce({ isLost: () => true, release: async () => {} });

    const outcome = await runMovementFiring({
      door: { kind: 'listen' },
      teamId: TEAM,
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement() as never,
      event,
      recordingTriggerType: 'webhook',
    });

    expect(outcome).toEqual({
      result: null,
      error: 'run lease lost; another instance may hold the run',
      leaseLost: true,
    });
    expect(recordMovementStep).not.toHaveBeenCalled();
    expect(finish).not.toHaveBeenCalled();
    expect(markParked).not.toHaveBeenCalled();
    expect(noteFirstFiringLeaseLost).toHaveBeenCalledWith('run-1');
  });

  it('a firing pinned to a version this build does not run is refused by the registry, before any catalog is assembled', async () => {
    const outcome = await runMovementFiring({
      door: { kind: 'listen' },
      teamId: TEAM,
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement({ languageVersion: '0.13.0' }) as never,
      event,
      recordingTriggerType: 'webhook',
    });

    expect(runCatalogSnapshotForTeam).not.toHaveBeenCalled();
    expect(runMovement).not.toHaveBeenCalled();
    expect(outcome.result).toBeNull();
    expect(outcome.error).toContain(runRefusal('0.13.0'));
  });

  it('a_library_whose_writers_lost_the_connection_refuses_new_runs: a fresh firing is refused naming the library and the connection, before any catalog is assembled, on no engine', async () => {
    const refusal = 'The library "helpers" no longer stands: none of the people who may change it may use the connection "Finance" it names.';
    libraryRefusal.mockResolvedValueOnce(refusal);
    const outcome = await runMovementFiring({
      door: { kind: 'listen' },
      teamId: TEAM,
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement() as never,
      event,
      recordingTriggerType: 'webhook',
    });

    expect(libraryRefusal).toHaveBeenCalledWith({ teamId: TEAM, source: CLEAN_SOURCE });
    expect(runCatalogSnapshotForTeam).not.toHaveBeenCalled();
    expect(runMovement).not.toHaveBeenCalled();
    expect(outcome).toEqual({ result: null, error: refusal });
  });

  it('a press of a 0.12 automation, whose engine this platform dropped, is refused before any catalog is assembled, on no engine', async () => {
    const { runCarriedSegment } = jest.requireMock('../carried_run') as { runCarriedSegment: jest.Mock };
    const outcome = await runMovementFiring({
      teamId: TEAM,
      door: { kind: 'manual', event: { pipelineInputId: 'trigger:mov-1', adapterType: 'manual', triggerType: 'webhook', payload: { text: 'x' } } },
      triggerId: 'mov-1',
      triggerName: 'Run now',
      movement: shippedMovement({ languageVersion: '0.12.13' }) as never,
      event,
      recordingTriggerType: 'webhook',
    });

    expect(runCatalogSnapshotForTeam).not.toHaveBeenCalled();
    expect(runMovement).not.toHaveBeenCalled();
    expect(runCarriedSegment).not.toHaveBeenCalled();
    expect(outcome.result).toBeNull();
    expect(outcome.error).toContain(runRefusal('0.12.13'));
  });

  it("a listen's firing of an automation on a version this build does not carry (a leftover trigger row) asks for listen first: refused, recorded failed, run on no engine", async () => {
    const { runCarriedSegment } = jest.requireMock('../carried_run') as { runCarriedSegment: jest.Mock };
    const { recordMovementFailureIssue } = jest.requireMock('../issues') as { recordMovementFailureIssue: jest.Mock };
    runCarriedSegment.mockResolvedValue({ movementName: 'intake', writes: [], extractionSites: {}, trace: [] });
    const listenRefusal = refusalOf('0.13.0', 'listen');
    expect(listenRefusal).toEqual(expect.any(String));

    const outcome = await runMovementFiring({
      teamId: TEAM,
      door: { kind: 'listen' },
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement({ languageVersion: '0.13.0' }) as never,
      event,
      recordingTriggerType: 'webhook',
    });

    expect(runCarriedSegment).not.toHaveBeenCalled();
    expect(runMovement).not.toHaveBeenCalled();
    expect(runCatalogSnapshotForTeam).not.toHaveBeenCalled();
    expect(takeRunLease).not.toHaveBeenCalled();
    expect(outcome).toEqual({ result: null, error: listenRefusal });
    expect(recordStepFailure).toHaveBeenCalledWith(expect.objectContaining({ tgId: 'movement:mov-1', message: listenRefusal }));
    expect(finish).toHaveBeenCalledTimes(1);
    expect(recordMovementFailureIssue).toHaveBeenCalledWith(expect.objectContaining({ movementId: 'mov-1', message: listenRefusal }));
  });

  it('contains a thrown engine error: failed step recorded, error returned as a value', async () => {
    runMovement.mockRejectedValue(
      new Error('MOVENG_UNSUPPORTED: nested movement declarations are not supported…'),
    );

    const outcome = await runMovementFiring({
      door: { kind: 'listen' },
      teamId: TEAM,
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement() as never,
      event,
      recordingTriggerType: 'webhook',
    });

    expect(recordStepFailure).toHaveBeenCalledWith(
      expect.objectContaining({
        tgId: 'movement:mov-1',
        message: expect.stringContaining('MOVENG_UNSUPPORTED'),
      }),
    );
    expect(finish).toHaveBeenCalledTimes(1);
    expect(outcome.result).toBeNull();
    expect(outcome.error).toContain('MOVENG_UNSUPPORTED');
    // A live failure lands in its issue (transition-gated alerting lives
    // there — layer 2), not a per-failure ping.
    const { recordMovementFailureIssue } = jest.requireMock('../issues') as {
      recordMovementFailureIssue: jest.Mock;
    };
    expect(recordMovementFailureIssue).toHaveBeenCalledWith(
      expect.objectContaining({
        movementId: 'mov-1',
        message: expect.stringContaining('MOVENG_UNSUPPORTED'),
      }),
    );
  });

  it('a dryRun (test run) failure stays quiet — no support notification', async () => {
    runMovement.mockRejectedValue(new Error('MOVENG_RUNTIME: boom'));

    const outcome = await runMovementFiring({
      door: { kind: 'listen' },
      teamId: TEAM,
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement() as never,
      event,
      recordingTriggerType: 'webhook',
      dryRun: true,
    });

    expect(outcome.error).toContain('MOVENG_RUNTIME');
    const { recordMovementFailureIssue } = jest.requireMock('../issues') as {
      recordMovementFailureIssue: jest.Mock;
    };
    // A dry-run failure records no issue (and therefore alerts nothing).
    expect(recordMovementFailureIssue).not.toHaveBeenCalled();
    expect(sendSlackNotification).not.toHaveBeenCalled();
  });

  it('a run that failed AFTER writing records those writes on the failed step', async () => {
    // The writes already hit the external systems — they must survive into the
    // run record, or the user re-runs and collides with them.
    const partial = {
      movementName: 'intake',
      writes: [
        {
          bindingName: 'co',
          adapterType: 'attio',
          recordType: 'attio:companies',
          created: true,
          committed: true,
          externalId: 'ext-1',
          writtenValues: { name: 'hi' },
          provenance: {},
        },
      ],
      extractionSites: {},
      trace: [],
    };
    const cause = new Error('slack: 422 Unprocessable Entity');
    runMovement.mockRejectedValue(new MovementRunFailed(cause, partial));

    const outcome = await runMovementFiring({
      door: { kind: 'listen' },
      teamId: TEAM,
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement() as never,
      event,
      recordingTriggerType: 'webhook',
    });

    expect(recordStepFailure).toHaveBeenCalledWith(
      expect.objectContaining({
        tgId: 'movement:mov-1',
        message: 'slack: 422 Unprocessable Entity',
        partial,
      }),
    );
    // Still a failure, and never a success step.
    expect(recordMovementStep).not.toHaveBeenCalled();
    expect(finish).toHaveBeenCalledTimes(1);
    expect(outcome.result).toBeNull();
    expect(outcome.error).toBe('slack: 422 Unprocessable Entity');
  });

  it('a clean run sends no notification', async () => {
    runMovement.mockResolvedValue({
      movementName: 'intake',
      writes: [],
    });
    await runMovementFiring({
      door: { kind: 'listen' },
      teamId: TEAM,
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement() as never,
      event,
      recordingTriggerType: 'webhook',
    });
    expect(sendSlackNotification).not.toHaveBeenCalled();
  });
});

describe('a firing runs under the movement\'s language version pin', () => {
  it('hands the engine the shipped version\'s pin, not the current version', async () => {
    runMovement.mockResolvedValue({ movementName: 'intake', writes: [], extractionSites: {}, trace: [] });
    await runMovementFiring({
      door: { kind: 'listen' },
      teamId: TEAM,
      triggerId: 't-1',
      triggerName: 'movement/intake_file/intake',
      movement: shippedMovement({ languageVersion: SAME_LINE }) as never,
      event,
      recordingTriggerType: 'webhook',
    });
    expect(runMovement).toHaveBeenCalledWith(expect.objectContaining({ languageVersion: SAME_LINE }));
  });
});

describe('resumeMovementFiring', () => {
  // The movement row's pin has since advanced to 2; the run started under 1.
  beforeEach(() => {
    getMovementRow.mockResolvedValue(movementRow({ languageVersion: '2' }));
  });

  const resumeInput = {
    teamId: TEAM,
    triggerId: 't-1',
    triggerName: 'movement/intake_file/intake',
    pinnedSource: CLEAN_SOURCE,
    pinnedLanguageVersion: SAME_LINE,
    movementVersionId: 'mv-1',
    runId: 'run-1' as never,
    movementId: 'mov-1',
    event,
    recordingTriggerType: 'webhook' as const,
    state: { address: 'stmt 0', scopeChain: [] } as never,
  };

  it('resumes under the version the run started with, not the movement\'s pin now', async () => {
    resumeMovement.mockResolvedValue({ movementName: 'intake', writes: [], extractionSites: {}, trace: [] });
    await resumeMovementFiring({ ...resumeInput, answer: true });
    expect(resumeMovement).toHaveBeenCalledWith(expect.objectContaining({ languageVersion: SAME_LINE }));
  });

  it("a run parked under 0.12, whose engine this platform dropped, is never handed to this release's engines: refused before any catalog is assembled", async () => {
    const outcome = await resumeMovementFiring({ ...resumeInput, pinnedLanguageVersion: '0.12.13', answer: true });

    expect(runCatalogSnapshotForTeam).not.toHaveBeenCalled();
    expect(resumeMovement).not.toHaveBeenCalled();
    expect(outcome.error).toContain(resumeRefusal('0.12.13'));
  });

  it('a_running_run_keeps_its_connection: resuming never asks about its libraries again, though one has since lost its standing', async () => {
    libraryRefusal.mockResolvedValue('The library "helpers" no longer stands.');
    resumeMovement.mockResolvedValue({ movementName: 'intake', writes: [], extractionSites: {}, trace: [] });
    const outcome = await resumeMovementFiring({ ...resumeInput, answer: true });
    libraryRefusal.mockResolvedValue(undefined);

    expect(libraryRefusal).not.toHaveBeenCalled();
    expect(resumeMovement).toHaveBeenCalled();
    expect(outcome.error).toBeUndefined();
  });

  it('resumes on the engine the run row says parked it', async () => {
    resumeMovement.mockResolvedValue({ movementName: 'intake', writes: [], extractionSites: {}, trace: [] });
    await resumeMovementFiring({ ...resumeInput, answer: true });
    expect(resumeMovement).toHaveBeenCalledWith(expect.objectContaining({ parkedOnEngine: 'rust' }));
  });

});

describe('movementForTrigger', () => {
  it('returns the row; null when it is gone', async () => {
    getMovementRow.mockResolvedValue(movementRow());
    await expect(
      movementForTrigger({ teamId: TEAM, movementId: 'mov-1' }),
    ).resolves.toMatchObject({ id: 'mov-1', name: 'intake_file' });

    getMovementRow.mockResolvedValue(null);
    await expect(
      movementForTrigger({ teamId: TEAM, movementId: 'ghost' }),
    ).resolves.toBeNull();
  });
});

describe('shippedMovementForTrigger', () => {
  it('is the row with its current version; the row\'s live text is not what fires', async () => {
    getMovementRow.mockResolvedValue(movementRow({ source: 'a draft', languageVersion: '0.12.0' }));
    loadPinnedVersion.mockResolvedValue({ source: CLEAN_SOURCE, languageVersion: '0.12.0' });
    await expect(shippedMovementForTrigger({ teamId: TEAM, movementId: 'mov-1' })).resolves.toMatchObject({
      kind: 'shipped',
      movement: { row: { id: 'mov-1', source: 'a draft' }, version: { id: 'mv-1', source: CLEAN_SOURCE, languageVersion: '0.12.0' } },
    });
    expect(loadPinnedVersion).toHaveBeenCalledWith('mv-1');
  });

  it('a movement with no current version never shipped', async () => {
    getMovementRow.mockResolvedValue(movementRow({ currentVersionId: null }));
    await expect(shippedMovementForTrigger({ teamId: TEAM, movementId: 'mov-1' })).resolves.toEqual({ kind: 'not_shipped' });
    expect(loadPinnedVersion).not.toHaveBeenCalled();
  });

  it('a gone row is missing', async () => {
    getMovementRow.mockResolvedValue(null);
    await expect(shippedMovementForTrigger({ teamId: TEAM, movementId: 'ghost' })).resolves.toEqual({ kind: 'missing' });
  });
});
