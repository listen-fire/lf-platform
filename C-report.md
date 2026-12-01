# Stream C report (run debugger and step-values setting)

## Status

Done through Task 10 (second agent, 2026-12-01). Only the final task, swapping the local engine tarballs for the published release, is left; it waits on Henry. Nothing pushed or published.

## Worktree and branch

- Platform: `/Users/henrystanford/src/lf-platform-C-debugger`, branch `ui-redesign-C`, cut from `ui-redesign-D` (6b385c5e).
- Engine fix: `/Users/henrystanford/src/listen-fire/.claude/worktrees/C-engine-shim`, branch `ui-redesign-C-shim`, cut from stream B's `worktree-agent-a66fd4c8a84e82cf4` (960522de33).
- Engine tarballs: `/Users/henrystanford/src/lf-platform-C-debugger/.engine-packs/` (excluded from git through `.git/info/exclude`).
  - `movement-lang` and `engine-contracts`: packed from B's worktree.
  - `engine`: packed from `ui-redesign-C-shim`.

## Commits

Platform (`ui-redesign-C`):
- c3e733d1 build: take the listen-fire engine with step recording, from local package files (Task 1)
- 48f21468 feat: a team setting for whether runs keep step values, and for how long (Task 2)
- e5fe2ae1 feat: runs record their steps at the team's level, fixed when they start (Task 3)

listen-fire (`ui-redesign-C-shim`):
- 15da4d33f0 fix(engine): the host shim reads a recorded write's index

## Verification

- Task 1:
  - `apps/api test:unit movement_engine/__test__/(library_closure|nested_calls|calls)`: 43 of 43 passed.
  - Type-checks: web clean; language-versions clean.
  - api: 85 errors, all in files this stream did not touch: investments, portfolio, `generated/kysely/Database.ts` (`LfPostgresLimiterSchema`, added by A's b60682f8 with no file behind it), files-s3, ocr-google, `models/user.ts`, `ops/push.ts`. Run `prisma generate` first in a fresh worktree, or about 330 more errors appear.
- Task 2:
  - `stepValues.integration`: 5 of 5 passed.
  - web `settings/team/__test__`: 10 of 10 passed.
  - api `every_route_decides|team_migration|product_gate`: 359 of 359 passed.
  - web type-check clean; api has no new errors.
- Task 3:
  - `recording_level|pinned_resume|movement_engine/__test__/timer_resume` (integration): 28 of 28 passed.
  - api has no new type errors.
- Engine fix:
  - `rust_run` and `rust_host` unit tests: 38 of 38 passed, the new write-index test included.
  - engine package type-check clean.
- Dev-loop screenshots: none yet. Task 2's settings-card screenshots were deferred, to batch them with Task 8's single dev-loop boot.

## Deviations

1. **Engine tarballs live in each manifest, not the catalog.** pnpm 9.15 refuses `file:` in a catalog (`ERR_PNPM_CATALOG_ENTRY_INVALID_SPEC`).
   - So 13 manifests name the tarballs directly.
   - Root `pnpm.overrides` (`@listen-fire/engine@^0.16.1` and the two siblings) catch transitive dependencies. Lang-0.15's 0.15.3 copies stay untouched.
   - The override also rewrites module peers, so `install` prints harmless "unmet peer" warnings.
2. **A carried lane's `runSegment` became a method signature,** as `resumeSegment` already is. The new trace entry type no longer matches 0.15's. The lane appends its own entries, which this release reads as its own.
3. **`team_step_values` has an `id` primary key and a unique `team_id`,** not `team_id` as the primary key. `automations.audit()` keys on `id`, as `team_engine` does. It has an audit trigger.
4. **Generated Kysely and Prisma types and tRPC `types.ts` were hand-patched,** as A and D did. A full codegen rewrites hundreds of unrelated lines from stale generated types.
5. **Henry's test-run ruling shaped Task 2's card and Task 3's rule:**
   - The card adds a line saying test runs keep their values either way.
   - The turn-off confirmation says only the values of runs a listener started are deleted within the hour.
   - Task 3 decides "author test" as: a dry run, or a carried version's manual door, or an event from the manual unit. A manual listen fires only on a press of Run now or runAutomation.
   - `recordingFor(setting)` became `runRecordingFor({ setting, authorTest, engine })` and `engineRecordingOf(level)`.
   - A carried version's run is `none` when values are off.
6. **The engine needed a fix outside stream B's branch.** B's `writeIndex` round changed only the Rust engine.
   - The TypeScript shim reads `write` entries strictly, so it threw "a write trace entry does not read". Every recorded run that writes failed.
   - I fixed the shim and the entry type on my own listen-fire branch (15da4d33f0), with a test.
   - B's branch, or the release, needs this commit.
7. **The step-values day choices live in `packages/platform-constants/step_values.ts`,** shared by api and web.

## Questions

1. Fold `ui-redesign-C-shim` 15da4d33f0 into B before release? Recommend yes: without it, no host can read a recorded write.
2. A's `automations.run_written_record` is missing from `apps/api/scripts/check_database_triggers.sh`'s exclusion list, and has no audit trigger. CI's trigger step would fail. Recommend a one-line exclusion, as other ledgers have.
   - Task 4's `run_step_values` will need the same exclusion.

## Henry's ruling, recorded (controller, 2026-12-01)

With step values off, the debugger page still shows the run's incoming event and its written values.
- The platform stores both anyway, for re-run.
- Build only the shown path. Drop the `SHOW_STORED_EVENT_WHEN_VALUES_OFF` switch and its "hidden" test.
- This amends the plan's global constraint and Task 6:
  - `event` is present for every recorded run.
  - Write values come from the stored write records.
- Trace members that carry values (scope, call arguments, AI output, condition reads) still stay out when values are off.

## Next steps, in order

Read `C-plan.md`, COMMON.md's integration notes, and the "Henry's ruling" section above first.

**Harness and dev-loop facts:**
- The real-run test harness is `apps/api/src/services/step_values/__test__/real_run.ts`. Its program puts a library `check` call at automation line 12, failing at library line 8 for "Vireo Robotics".
- A test that mocks the catalog must import the harness (which loads the dispatch) BEFORE it imports the mocked catalog, or the firing binds a second, empty mock. See `recording_level.integration.test.ts`.
- A listener's run in tests uses `eventOf(text, 'listener')`. That is the manual arrival with its event naming `slack` as the delivering module.
- Use `corepack pnpm`. The api `.env` (throwaway, gitignored) points at port 9434, database `lf_test_a`.
- After repacking a tarball at the same path, run `corepack pnpm install`. It updates the lockfile's integrity line.

**Tasks:**
1. **Task 4**, values kept apart from the trace.
   - Add `split.ts` (`VALUE_MEMBERS` with `satisfies`; keep the `RUN_PAUSED_COST_CAP` warning message).
   - Add `trace_of_run.ts`.
   - Add the `run_step_values` table. It needs the same id-and-audit question as `team_step_values`, or an exclusion in the trigger check. It also needs a manifest `via` entry and a cleanup entry.
   - Add the `movement_version (team_id, content_hash)` index.
   - Recorder: mint a `valuesKey` per segment. Strip in `flushLiveTrace`, in `recordMovementStep` / `recordStepFailure`, and in `persistSegment`. Upsert values only when `recording.level === 'values'`.
   - The recorder's level is `recorder.recording`. Undefined means an old run: store the trace as it is.
   - `inspectMovementRun` in `run_now.ts` reads `traceOfRun`, keeping today's kinds only.
   - Sweep rule, per the ruling: delete by `recorded_at` past the team's days (30 with no row). Delete `team_setting` runs' values once `keep = false`. To know the rule per row, store `recording_reason` on the values row or join `trigger_run`.
2. **Task 5**: the sweep.
3. **Task 6**: `runPage`, on the shown path for the event and written values.
4. **Task 7**: the step model. Join writes by (segment, `writeIndex`), per the plan's Task 10 note.
5. **Task 8**: the page. Batch the dev loop: Task 2's settings screenshots too, at desktop and 375px.
6. **Task 9**: the summary view and the links.
7. **Task 10**: writes name their record.
8. **Final task**, waits on Henry: swap the tarballs for the published release.
   - Restore `catalog:` in the 13 manifests.
   - Remove the 3 root overrides.
   - Bump the catalog.


---

# Continuation (second agent, 2026-12-01): Tasks 4–10

## Commits (on `ui-redesign-C`, after e5fe2ae1)

- 23be7d3a fix(ci): run_written_record joins write_ledger on the audit-trigger exclusion list (ruling 2)
- e6f7fe90 Task 4: step values stored apart from the trace (`run_step_values`), only when the run keeps them
- 3c7e6b84 Task 5: hourly sweep of step values
- 0268ada7 Task 6: the run page query (`views.controlTower.runPage`)
- 4e9de36e Task 7: the step model (`packages/platform-constants/run_steps.ts`)
- c8ae7da3 Task 8: the debugger page `/runs/[runId]`
- 2907bffc Task 9: summary view; Activity rows, Runs rows and Home failed cards open the run page; old expanded row and `getTgRun` deleted
- 3d36ef39 Task 10: writes name their record; re-run says "these only fill empty fields"
- a90795ba fix: a write step's title in words

## Verification

- Ruling 2: CI's step run locally (fresh DB, `init.sql` + `schema.sql`, `scripts/check_database_triggers.sh`): failed naming `automations.run_written_record` before, exit 0 after; exit 0 again after Task 4 added `run_step_values` to the same list.
- Integration (real DB, real engine): `values_apart` 5/5, `sweep` 1/1, `run_page` 11/11, `run_steps` 5/5, `trigger_run|lf_host_rows|recording_level|team_migration` 20/20.
- Unit: api `split` 8/8, `run_steps` 7/7, `every_route_decides` 332/332, `automations_registry` 35/35, `team_migration|step_values|run_now` 40/40; web `components/runs` 16/16.
- Type-check under Node 22.23.4: web and platform-constants clean; api has no errors in files this stream touched (85 pre-existing ones remain: investments, portfolio, `Database.ts`, `models/user.ts`, `ops/push.ts`, `services.ts`, `verify_image_ocr.ts`, one backfill test).
- Dev loop (`dev:loop:agent`), screenshots in `/private/tmp/claude-501/shots-C/`, each read:
  - values-kept run failing in the library (Run now): `kept-desktop.png` opens on helpers line 8 in red, stack `check helpers:8` ← `go welcome:16`; `kept-stepped-back.png` step 8 shows `line = "Welcome Vireo Robotics"` and one write; `kept-700.png`, `kept-375.png`, `kept-375-panels.png` stack the panels under a 340px code pane, icon-only buttons.
  - same program fired by a Slack listener on a values-off team: `off-desktop.png` (admin line, "values not kept" inline), `off-desktop-back.png` (scope `line values not kept`), `off-start.png` (event fields shown), `off-write-desktop.png` (written value shown from the stored record, id hidden).
  - pre-recording run (`dev:seed:runs`): `summary-desktop.png`, `summary-375.png`.
  - links: a Runs row, an Activity row and Home's Open each land on `/runs/<id>` (checked by `location.pathname` after the click).
  - Task 2's card: `settings-on-1440.png`, `settings-on-375.png`, `settings-confirm-off-375.png`, `settings-off-375.png`.

## Deviations

1. Per Henry's ruling, a values-off run page carries the event's fields and each write's stored record. The plan's "no sentinel in `steps`" check covers the stored trace only; write records and `trigger_payload` keep their values, as before.
2. A `values` run always gets its values row, even with nothing in it, so a missing row reads as "deleted".
3. MCP `inspectRun` also drops the members recording added to old kinds (`gate.reads`, `plugin.args/result`, `block.recorded/landed`), and the new `parked` kind.
4. The sweep deletes a listener's run values once values are off, and an author test's after the team's days (30 with no row). It reads `trigger_run.recording_reason` by join, not a column on the values row.
5. Step-model tests live in apps/api (`run_steps.unit.test.ts` for hand cases, `run_steps.integration.test.ts` for real-engine traces). `platform-constants` has no test runner.
6. `stackAt` takes the fired function's name as a third argument. A call's return landing back on its caller's line is a step of its own. Step over skips a walk's iterations, but steps into an `if` arm, as DevTools does.
7. Below values a call carries no arguments, so Scope lists only what the frame set.
8. Write records are joined server-side in `runPage` by (segment, `writeIndex`) and ride on each `write` entry as `record`.
9. The record id shows only when values are kept; the type always shows.
10. `fillsOnly` checks every field the stored record wrote against the entry's `modes`, because a plain field has no mode.
11. The "Run not found" access path in `runPage` copies `getTgRun`'s check; it has no router-level test. Library withholding is tested at the service level.
12. The 10,000-item walk is verified by integration tests, not by dev-loop screenshot. Its trace keeps 20 iterations and one "Iterations 21 to 10,000 not recorded" step, and step over lands past the walk.
13. `packages/trpc/types.ts` is still hand-patched: `runPage`, `fillsOnly`, `getTgRun` removed. A full codegen rewrites about 800 unrelated valuations lines.

## Notes for the gate

- `every_route_decides` failed once on `views.graphExplorer.walk`, then passed twice. Flaky, untouched by this stream.
- The dev loop rewrote `apps/api/test-harness-data/fake-channels.db`; restored with checkout, not committed.

## Next steps, in order

1. (Waits on Henry) Final task: swap the tarballs for the published release that carries B with the shim fix 15da4d33f0 — restore `catalog:` in the 13 manifests, remove the 3 root overrides, bump the catalog, `corepack pnpm install`.
2. Platform gate.
