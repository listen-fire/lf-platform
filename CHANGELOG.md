# Changelog

Every pull request that changes what an operator sets or what a deploy applies adds a line under
Unreleased in the same pull request. Tagging a release moves the Unreleased entries under a heading
for the new version, with the date. When a new minor line is cut, move the previous minor's sections
(with their link references) into `docs/changelog/v0.N.md` and list it under Earlier releases.

This file is shared history. Up to the split into two repositories (0.12.0) it was one file for two
audiences, an operator running a self-hosted installation and an author writing automations in the
movement language, and both repositories keep it in full. From the split on, this repository's
Unreleased section takes only the platform's entries (configuration, the deploy, the web app, the
API, integrations the platform hosts, upgrading automations pinned to versions 1 to 4); the language's
entries live in `listen-fire`'s `CHANGELOG.md`. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
versions are the git tags described in [`deploy/UPGRADING.md`](deploy/UPGRADING.md).

## [Unreleased]

<!-- add merged PRs here -->

Node 24. No migration, no new setting, no deploy step.

- **The images run Node 24.23.0** (they ran 22.23.4). The language's next releases need Node 24.20 or later; this release changes nothing else about what the platform does.
- **Before upgrading:** if you run the api outside the published images (your own Dockerfile, a buildpack, a VM), install Node 24.20 or later there first. A custom image built from a published one needs a rebuild on the new base; one built from `node:22` needs its base moved to `node:24`.
- **The SQLite library moves to version 12** (`better-sqlite3` 12.11.1, from 11). Version 11 does not compile on Node 24. The api uses it to export a knowledge graph as a SQLite file, and the published images carry a prebuilt copy. If you build the api yourself you need nothing extra for it; if you build the demo's stand-in services image, it installs version 12 as well. Nothing to do for the published images.
- **The S3 file storage and Google OCR packages move to `@listen-fire/files-s3` 0.12.9 and `@listen-fire/ocr-google` 0.12.7** (from 0.12.8 and 0.12.6). Between those releases the only change in each package is the Node range it accepts (`>=24.20.0 <25`, it was `>=22.23.4 <23`); no code, option or environment variable changed. If you leave these optional packages out of your build, leave them out as before. If you include them, they need Node 24.20 or later and will not install on Node 22.
- **Dependencies move for published advisories:** `axios` to 1.23.0 (used by the Mailgun and Slack packages), `unzipper` to 0.12.5 (used only by the spreadsheet library's streaming reader, which the platform does not call) and `domutils` to 4.1.2 (used by the HTML to text conversion in the email and Gmail packages; the converted text is unchanged on the checks run). The unused `cheerio` and `react-world-flags` packages are removed from the api, along with the two overrides that existed only for them. Nothing in the platform's behaviour changes.
- **After upgrading:** check `/healthz/workers` for the version, then compare one trusted automation's run with its previous run, as for any release.
- **Rolling back** is the previous image; nothing in the database changed.

## [0.16.13] - 2026-12-04

A security fix. No migration, no new setting, no deploy step.

- **DOMPurify moves to 3.5.1**, past GHSA-hrxw-jjj6-2g2j (high), for the web app's own copy and the PDF library's.

## [0.16.12] - 2026-12-04

A calmer adapter page. No migration, no new setting, no deploy step.

- **An adapter's page has four levels of text.** The header shows the description's first sentence; the full description is an About section at the bottom. Each event and record is one line until opened, and an opened one lists every field by name and type, with a field's description shown on click. A record now lists all its fields, not the first six.
- **The credential is picked in the connect line.** The credential's name in the connect line opens a menu of the credentials you may use, ending in "Add credential"; the pick sets both the line and what the page describes. The separate Credentials card is gone. With no credential yet, the page offers to add one in its place.

## [0.16.11] - 2026-12-03

The Adapters and Plugins pages are a reference for writing automations, and each MCP server is its own adapter. One additive migration and one new deploy step, `group_mcp_credentials.js`, after the access statements: see `deploy/UPGRADING.md`. If MCP connections are on, check your MCP addresses before upgrading (below).

- **Each MCP server is a team record, with each person's credential under it.** One additive migration (`automations.mcp_server`, and `mcp_server_id` on `external_service_credentials`) and one new deploy step after the access statements, `node build/scripts/group_mcp_credentials.js`, which puts each existing MCP credential under its server by address (the address without its query string, which can carry a key). The step decrypts credentials, so it needs `ENCRYPTION_MASTER_KEY` and `ENCRYPTION_SALT_BASE64` wherever it runs; compose and Render's pre-deploy command already have them. After a rolling deploy, run it once more by hand (`up.sh` does). Programs that say ``connect `@lf/mcp` using X`` are unchanged.
- **Upgrading with MCP connections on: check your MCP addresses first.** The grouping step gives every existing MCP credential a server entry, private credentials included. Everyone on the team then sees each server's address without its query string, and who added it. Some services put the key in the address's path (for example `…/s/<key>/mcp`); such a key would show as the server's name. Before upgrading, look at your MCP credentials' addresses, and move any key in a path into the token field or replace the credential. Installations with MCP connections off are not affected.
- **The Adapters and Plugins pages are a reference for writing automations.** An adapter's page shows what it listens for and what it reads and writes, or which tools an MCP server offers, read live through a credential you pick. It also shows how to use it in an automation, its credentials, and which automations use it. A package's page shows each call as it is written in the language, with its arguments and what it gives back. Refresh and Remove are in a ⋯ menu at the top right.
- **Each MCP server is its own adapter, and anyone on the team may add one.** Connecting to a server that is already there adds only your credential. An admin can remove a server once no credentials use it. Paste the address without any key; if the address opens the server with no sign-in, the form warns that everyone on the team will see it, and you choose whether to go ahead.
- **Knowledge graph and Valuations show on the Adapters page only where those products run.** Opening one where it does not run answers "not found".
- **"Other triggers" is gone from Automations.** Each listen now shows under its adapter's "Used by".

## [0.16.10] - 2026-12-03

Add your own module servers, as adapters and plugins. One additive migration and no change to how you deploy: follow 0.16.1's order in `deploy/UPGRADING.md`.

- **Add your own.** A team admin pastes a module server's address and secret on the Adapters or Plugins page. The platform reads the server's manifest, shows what it offers, and installs it for the team. When MCP connections are on, the Adapters page offers an MCP server first.
- **Team plugins run.** An automation imports a team plugin by its package, or by its bare name when no other plugin holds it, and the engine calls the server over the adapter protocol. A plugin whose bare name another plugin already holds is refused at install, by name.
- **Refresh and Remove check your automations first.** Each lists the saved automations that would stop working, or that could not be checked, before you go ahead or cancel.
- **Only team admins add, refresh or remove a server.** Anyone on the team may use what is installed.
- **The Adapters and Plugins pages are a list beside a detail pane,** like Credentials. Built-ins this deployment cannot use are hidden: email shows when outbound email is configured, WhatsApp when the Meta app is.
- **Cmd-K finds credentials, adapters and plugins.**
- **A run that names a plugin that does not exist fails, naming it.** It used to skip the plugin and log `[movement:transform] no such plugin — skipping`. Search your logs for that line before upgrading: each hit is an automation that will now fail.
- **The Settings form for typing an adapter's details by hand is gone.** Existing installs keep working; refreshing one reads its manifest from the server.
- **Upgrading.** The migration records when each installed server's manifest was last read. Installs typed by hand have none until they are refreshed.

## [0.16.9] - 2026-12-03

The run debugger keeps and shows more of what a run saw. No migration and no change to how you deploy: follow 0.16.1's order in `deploy/UPGRADING.md`. Takes listen-fire 0.16.4.

- **A run keeps up to 4 MB of step values** (it was 256 KB), so a long loop no longer runs out partway.
- **A run that succeeded keeps its step values 7 days; any other run keeps them for the team's chosen period.** A succeeded run's 7 days count from when it succeeded, so a run that parked for a week keeps its early values. A team that chose 7 days keeps every run's values 7 days. **The first hourly sweep after upgrading deletes the step values of succeeded runs that are already older than 7 days.**
- **The run debugger says when a run's value limit ran out.** A value the limit left out reads "the run's value limit ran out before this step", and a line above the panels says how many steps kept no values. "Values not kept" now means only that the values are off or were deleted.
- **A graph a run builds shows what it holds at each step**, rebuilt from the writes into it, and those writes say "written" rather than "not landed". Where a write cannot be shown exactly (a merge by `unique by`, or iterations of a loop that were not recorded), the graph says some writes into it are not shown, and which iterations. Runs recorded before this release show the graph as it was when first set.
- **A function passed to `map`, `filter`, `reduce`, `sort`, `List.groupBy` or `List.keyBy` shows its parameter** (the `e` in `(e) => ...`) on each recorded pass, as a walk's name already did. A loop still records its first 20 passes.

## [0.16.8] - 2026-12-03

The Credentials page, redesigned as a list beside a detail pane. One additive migration and no change to how you deploy: follow 0.16.1's order in `deploy/UPGRADING.md`.

- **A list and a detail pane.** Each credential shows its name, its system, the account it signs in as, who set it and when, and who may use it. Search and a filter sit above the list. On a phone the detail opens as its own page.
- **Act from the detail.** Reconnect a sign-in, replace a key, edit or delete. Each system's form and sign-in come from one description per system on the server. A credential's secret is never shown.
- **A credential you may not use** shows its system, how it connects, who set it and who may use it, never its contents.
- **Built-in channels** have a detail page of their own.
- **Custom triggers moved to Automations,** listed there as "Other triggers". Custom and Web upload left the Credentials page.
- **Slack credentials from the retired Slack app show "needs reconnecting".** Hosted automations already could not use them, but ops alerts and local `lf` runs still read them. Reconnecting moves one to the Listen-Fire Slack app, so a different bot posts.
- **A new credential's name must be one a program can import** (`google_drive`, not `Google Drive`). Existing names are untouched.
- **Upgrading.** The migration records who set each credential and when, and fills existing rows from their creator and creation time. A credential the previous api adds while it still runs has no setter.

## [0.16.7] - 2026-12-02

The run debugger shows more of what a run saw, and finding code is quicker. No migration and no change to how you deploy: follow 0.16.1's order in `deploy/UPGRADING.md`.

- **Scope shows arguments and bound names.** A run's Scope lists the arguments of the function a listen fired and the names a walk binds (`m` in `mail-[m:Messages]->`, a block's name inside its iteration). A run recorded before this release shows what it showed before.
- **Hover a name to see its value.** In the debugger's code, hovering a name in scope shows its value at the current step.
- **Long values collapse.** A long value in the debugger's sidebar shows two lines and expands on click.
- **Cmd-F in the editor searches the whole automation,** with an exact count of matches, including lines off screen.
- **Cmd-K finds code.** Lines of code from the automations you may read appear in a Code group below the other results, and open the automation at that line.
- listen-fire 0.16.3: a recorded run keeps a fired function's arguments, a walk's names and a connected system's record as its declared fields.

## [0.16.6] - 2026-12-02

The diagram drops two more kinds of noise. No migration and no change to how you deploy: follow 0.16.1's order in `deploy/UPGRADING.md`.

- **A call to a function that only reshapes data is not drawn.** Calling a local or imported function whose body reads no system, writes nothing, calls no model and never waits leaves the diagram, as such a loop already does; the step that uses its result lists it under "Built from".
- **A `map` over a one-item list is one step, not a loop.** The `map([x], …, { onError: 'warn' })` way of saying "do this, and don't fail on it" draws as that step with "(failure only warns)" (or "(failure ignored)"), or as a box with no loop marker when it holds several steps.
- `@listen-fire/bpmn` 0.16.4.

## [0.16.5] - 2026-12-02

Focus mode for the diagram. No migration and no change to how you deploy: follow 0.16.1's order in `deploy/UPGRADING.md`.

- **Focus mode.** An expand button beside −, + and Fit lays the diagram over the whole browser window; the same button or Esc brings the normal layout back, keeping the selection and the reader's pan and zoom. The selected step's details float as a card in a corner of the diagram, along the bottom edge on a narrow screen. The editor, the public story link and the chat preview all have it; in a chat app that offers a fullscreen view, the preview asks for it.

## [0.16.4] - 2026-12-02

The diagram draws what a process reader needs, and the editor's catalog respects read lists. No migration and no change to how you deploy: follow 0.16.1's order in `deploy/UPGRADING.md`.

- **The editor catalog sends a person only the automations they may read.** It sent every saved automation's source to any signed-in member, whatever that automation's read list said, so a library with a narrower read list was readable through the editor.
- **An imported movement is drawn as its own process.** A call to a movement imported from another saved automation points at that movement's process, as a call to one in the same file does, and its systems get their own pools with their own names. It is drawn only when everyone who can read the importing automation can also read the imported one; otherwise the call stays a closed step.
- **Loops that only reshape data are not drawn.** A `map` or traversal whose body reads no system, writes nothing, calls no model and never waits leaves the diagram; the read it consumed carries its result.
- **A step's panel says what it was built from.** Each value a step uses that is no longer drawn is listed under "Built from", with the system reads it came from ("lines, from Evertrace Signals"), and a step in an imported automation names its file.
- `@listen-fire/bpmn` 0.16.3.

## [0.16.3] - 2026-12-01

The run views, rebuilt: a run opens as a debugger over the code that ran, and a finished run can be run again. Four additive migrations and no change to how you deploy: follow 0.16.1's order in `deploy/UPGRADING.md`.

- **A run opens as a debugger.** A run's page shows the code that ran, one file at a time, and steps through it: over, into, out, back, to the start and to the failure. Beside the code are the current step, its scope, the call stack and the writes so far. A run from before this release opens as a summary.
- **Step values are off by default, and a team admin decides.** Settings → Step values keeps what each step saw for 7, 30 or 90 days; an hourly sweep then deletes the values and keeps where the run went. Off, a run records the lines it went through but not the values; the event that started it and the records it wrote still show. A run an author starts to test keeps its values for the period either way. Values are stored apart from the run's trace, in `run_step_values`.
- **Re-run a finished run.** From Runs or the run's page, behind a confirmation that lists the records the run already wrote. It warns when another run wrote the same records within the hour.
- **Home and Runs.** Home is a dashboard: today's numbers, the runs that failed, and each automation with what it listens for, in full, and its runs by hour. Runs lists every run in the team, filtered by automation and outcome.
- **The diagram replaces the story view.** The editor's Diagram tab, the story link and the chat preview draw the automation as a BPMN diagram; selecting a step shows the fields it sets. An automation pinned before 0.16 shows a prompt to upgrade it instead.
- **The listen-fire light brand:** palette, fonts, wordmark and favicons.
- **Language 0.16.2.** The platform takes listen-fire 0.16.2, by way of 0.16.1, patches of the 0.16 line: every automation that checked and ran on 0.16.0 checks and runs the same, and a new save pins 0.16.2. An automation that relies on 0.16.1's wider narrowing is refused by a release on 0.16.0, so roll back past this release only with that in mind. The language's own entries are in `listen-fire`'s `CHANGELOG.md`.
- **Logs go to stderr.** The api, the drain and every script now write their log lines to stderr, where they wrote to stdout: the platform logs through the engine's logger, whose default stream moved. Under `LOG_FORMAT=json` Cloud Run and `docker logs` read both streams alike, and the severity comes from each line; a deploy that reads plain text lines and takes stderr as errors should set `LOG_FORMAT=json`. The line each run logged (`movement engine: engine=rust run=… outcome=…`) is no longer logged in production; the run's engine is still recorded on the run.
- A parse error in an automation is placed at its line and column in the check's answer, where the installed check put it at the start of the file.
- A listen whose filtered hop is named twice on one edge, but whose module's arrivals carry that edge once, is refused at save, as the language's listen judge refuses to fire it. No module the platform hosts can write one.

## [0.16.2] - 2026-11-17

A patch on 0.16.1, with no schema change and no change to how you deploy: follow 0.16.1's order in `deploy/UPGRADING.md`.

- **A carried listen's polls are listed with the automation's arrivals.** On 0.16.0 and 0.16.1, a listen pinned to 0.15 that polls (a schedule, the system events, a Gmail inbox) started its runs, but kept no delivery for the page that started them, so the arrivals list left them out and they could not be replayed. They are now kept as a current version's polls are, listed, and can be replayed or run again with their event. Runs before this release stay unlisted; the runs list still shows them.
- **Release Applied names the platform release.** Its `Reason` reads `release v0.16.2 is running, on language 0.16.0`; it said only the language version, so a patch release read as the release before it. Each release is its own event, so two releases of one language version are two events. `Version` is still the language version. A release recorded before this one keeps the old wording.
- The deploy check says when it has queued the release's subscription sync.

## [0.16.1] - 2026-11-16

A patch on 0.16.0: an automation pinned to 0.15 keeps its listens' place across the release and across its upgrade to 0.16. Read `deploy/UPGRADING.md` before deploying: no 0.16.0 service, and no drain inside a 0.16.0 api, may still run once 0.16.1 starts.

- **A carried listen keeps its place across a release.** On 0.16.0, a listen pinned to 0.15 that polls (a Gmail inbox, the system events, a schedule) started over at its first poll after the deploy, because its poll was filed under a new name. What arrived between the last 0.15.3 poll and that first poll was never heard; a `Release Applied` listen missed the release. On 0.16.1 such a listen resumes from the newest place it had: the one 0.16.0 kept, or else the one 0.15.3 kept. What 0.16.0 already missed stays missed: its deliveries were never kept.
- **A listen that brought its own place from 0.12 polls alone again.** 0.16.0 let it share a poll with other listens on the same source; 0.16.1 restores the rule it had on 0.15.3.
- **Upgrading an automation from 0.15 to 0.16 keeps each listen's place.** The upgrade moves where each polled listen stands onto the name it polls under afterwards, in the upgrade's own write: nothing is replayed from an older place and nothing is lost. A poll that is running when the upgrade commits fires its page once.
- **A carried listen on a webhook hears its deliveries after a release.** The subscription it had under 0.15.3 becomes its own, with the webhook at the source unchanged, once per release and without anyone saving. An upgrade does the same in its own write. Deliveries in the seconds between the new api taking traffic and that step are kept and can be replayed.
- A save that cannot read a listen's carried mark is refused with the listen named, rather than dropping the mark.
- The deploy check also stops the deployment when it cannot queue the release's subscription sync; running the step again retries it.
- An upgrade off 0.12 or a legacy version keeps the listen's 0.12 webhook until its own subscription is up, and a webhook the sync retires is removed at the source on a later sync if the first removal fails.

## [0.16.0] - 2026-11-16

Takes listen-fire 0.16.0 and states who may reach what. Read `deploy/UPGRADING.md` before deploying: the deploy stops while a run is parked on language versions 1 to 4 or 0.12, and the access statement step runs a second time once the new api is healthy.

- Who may reach what is now stated on each automation, connection and library, and an event is seen only by someone who may use its connection. An automation has two lists: read, and write (change, run and delete it, and change its lists). A connection has one, use (run automations on it and read through it). A file that exports is a library and has a third list, use: who may import and call it without reading its source; use on a library covers the connections it reaches. Each list takes the team or members of it. A team has a third level, **admin**, above write: only an admin invites or removes people, changes someone's level, renames the team, switches the team's engine, claims or releases a public inbox, or reads a delivery's kept request; an admin also sees every automation and connection on the team (locked ones show name and lists only) and may change any list. The web shows and changes the lists in each access panel; agents read them in `getAutomation`'s and `describeConnection`'s `access` and change them with `setAccess`. Creating something states its lists: `saveAutomation` takes `statements` for a new automation (and the use list for its first export), and `connectSystem` a use list for a new connection, as the person chose them. A creation with no person in it (a script, lf, a harness) gets the team. A save may name only connections and libraries the saver may use, and plays back, one plain line per listen, what it fires on (`playback`; it passes no judgement, so it is not among `warnings`). To see a stored event you need use on its connection; to run an automation with an event you need write on it; a replay reruns only that automation's listens; and "why didn't this fire?" lists only the listens of automations you may read. A connection lists its recent deliveries, so an event that set nothing off can be found and asked about: the web's "Recent events" on each account, and `listDeliveries` for agents, need use on the connection. Who may set a Slack listen off is now the listen's own filter. The platform serves the team's host functions as the plugin package `@lf-platform/team` (`isMember` and `userFor`), which a filter calls on a claim an event carries (for Slack, `User Email`), and the app's own messages are told apart by `Sent By This App`. A listen on 0.16 is judged by its filter alone, at the door.
- **Upgrading.** The deploy's statement step gives everything saved before this release the reach its team has today, and its use backfill gives each library the use list that matches its read list (`deploy/UPGRADING.md`). The migration makes every member who was not read-only an admin, so nobody loses what they could do; demote people afterwards as you like. The public identity's membership stays write. A self-hosted installation on the static principal (`LISTEN_FIRE_ACCESS` unset) is now admin; set `LISTEN_FIRE_ACCESS=write` to narrow it. Stop the previous api's drain before the new api starts. While it runs, the previous api still creates automations and connections with no statement; the deploy's second statement run gives them one. Nothing moves a pin by itself. A Slack listen on a 0.15 pin keeps the old rule (only registered team members set it off); it changes only when its automation is upgraded. Upgrading it holds the pin and reports the listen as open under 0.16, with a fix that adds the team check and keeps out the app's own messages; the fix is shown as a diff and applied only when the author, a person or an agent, accepts it.
- **Rolling back.** The previous release reads none of the lists and does not know admin: run against the migrated database, it lets every member reach everything again and refuses member management to anyone who holds the new level. A rollback is a restore of the snapshot taken before the upgrade, as `deploy/UPGRADING.md` says, not a re-pin of the tag.
- **Engines.** The platform runs two language engines side by side, 0.16 and the carried 0.15. The 0.12 engine and the TypeScript engine for versions 1 to 4 are gone.
  - An automation on a 0.15 pin keeps running on the carried 0.15 engine. It uses 0.15's own checker, modules and filter evaluator.
  - A Slack listen on a 0.15 pin keeps the old Slack check, so only registered team members set it off, until the automation is upgraded.
  - A 0.15 automation's events show as a 0.16 automation's do: its runs name the delivery that started them, and its arrivals (web and `listArrivals`) list an event its old check stopped as `does_not_fire`, with the reason. "Why didn't this fire?", "run with this event" and replay answer for it with 0.15's own filter evaluator and check, on its own pin. A new migration adds `trigger_event.delivery_id`, and fills it for earlier receipts whose key names their delivery (reading rows and pushes).
  - An earlier 0.15 receipt from the email or WhatsApp door names no delivery, and cannot be filled. An unforced replay of a delivery kept before this release may therefore run its event again, while that delivery is within its retention.
  - A saved automation on a pin of 1 to 4 or 0.12 is held: it does not run, listen, resume or present. Its text is still checked, by the frozen 0.12 parser, and it upgrades through that parser.
  - The deploy check refuses while a run is parked on a dropped pin. Cancel or finish those runs, or upgrade their automations, before deploying.

## [0.15.3] - 2026-11-12

A patch on 0.15.2. The language core stays at 0.15.2; only the Affinity module and the platform's own Bright Data and LinkedIn handling move. Nothing needs setting: the new Bright Data settings default to the values below.

- Affinity module 0.14.2: an organisation whose domain Affinity refuses (a punycode domain, say) is now written without the domain instead of failing, and the ops Slack channel gets an alert naming the organisation and the domain.
- A LinkedIn profile that Bright Data reports as a dead page is logged as information, not an error. The page cannot be opened (private, renamed or gone), and research carries on without it, so it no longer alerts on a healthy run. Every other Bright Data error code still logs as an error.
- Failed Bright Data searches now slow every search down once they come in a row. A single failure worth retrying (a 5xx, a timeout, an empty or malformed reply) only makes that search wait 15 seconds before its retry, and other searches carry on. The second failure in a row closes the search zone for every process for 15 seconds, the third for 30, and the fourth and later for 60, each spread by up to 20% either side; a success starts the count again. A 429 always closes the zone at once, for at least its `Retry-After` (30 seconds when it names none). At most 4 searches run at once, beside the 14 a minute. The new settings `BRIGHT_DATA_SERP_CONCURRENT`, `BRIGHT_DATA_SERP_BACKOFF_BASE_MS`, `BRIGHT_DATA_SERP_BACKOFF_MAX_MS` and `BRIGHT_DATA_SERP_BACKOFF_JITTER` each default to those values, so nothing needs setting. Each search's log line now carries the pause it set (`pauseMs`) and whether it closed the zone (`closedZone`).

## [0.15.2] - 2026-11-06

The platform release that matches the language's 0.15.2, and the first full release since 0.12.13. It moves the core from 0.12.13 to 0.15.2 through 0.13 and 0.15.1, so the lines below name the core at each step; the catalog block says where it ended. Automations pinned to 0.12 keep running on 0.12's own engine in the same service until each is upgraded. Moving off 0.12.13 asks something of you: read [`deploy/UPGRADING.md`](deploy/UPGRADING.md), from "Before moving off 0.12.13".

- The language core is at 0.15.2 (the catalog block), a patch of the same compatibility key 0.15 (the language's CHANGELOG, 0.15.2). A recursion past the run's call limit ends the run with `MOVENG_CALL_DEPTH` instead of aborting the process. A 0.15.2 `listen-fire` puts `hostRelease` on every request to a slot module, which this platform's store, movements and secrets modules do not read. Runners sharing a secrets module now record who holds each webhook in the credential's `webhook_holders`; nothing in this platform reads that field, so its own webhook subscriptions still ignore other runners' holders. `@listen-fire/web` is 0.12.11.
- Person research finds text about a person more cheaply, and says what it found without claiming more. `linkedin_research` takes an optional `context` (text the caller already has about the person; it steers the searches and is never evidence alone) and returns an optional `activity_text`: the passages that name the person and something tying them to their profile, each under its address. It can arrive alone, with no summary and no confidence, which means nothing beyond that text was confirmed. It asks `site:linkedin.com/in/<slug>` first, runs up to two activity queries inside four searches, counts the person's own posts as evidence, and reads the paid profile only when nothing ties the person down. A location ties nobody down. On the Bright Data search provider a result's plain text `extensions` (often \"location · role · organisation\") now lead its snippet, for every caller of the search; the Google provider is unchanged. The handbook chapter and the Plugins page say so.
- A burst of deliveries no longer hangs a process with a small database pool: a door's keep reads on its own transaction, and the team's doors lock is held on a pool of its own of 2 connections, where a door waits its turn. A process can hold 2 more connections than before.
- **A pool setting above 4 is no longer needed to avoid that hang.** If you raised `KYSELY_POOL_MAX` or `PRISMA_POOL_MAX` on a worker as a stopgap, you can set it back once this release has replaced every older process, since one still running the old code can still hang. One process holds at most 2 x `PRISMA_POOL_MAX` + `KYSELY_POOL_MAX` + 8 (the limiter's pool) + 2 (the doors lock's pool), plus a short-lived connection for each advisory or write lock it takes. At 4 and 4 that is 22 a process. Add every API and worker process together, and count old and new revisions side by side during a deploy, against your database's connection limit.
- The same hang no longer happens in the turns of schedules and polls pinned to 0.12. A turn asks whether the team's engine is lf before it opens its transaction, where it used to ask while holding a connection of the pool: with as many schedules due in one drain pass as the pool had connections (4 at the default), every turn held a connection waiting for a read that needed one, and the process stood still until restarted. The line above holds for them only from this release, so keep a raised pool setting on a worker that runs 0.12 schedules until every older process is gone.
- Every wait on the doors lock now ends, so a webhook door can fail and be retried but never hang. A door waits at most 4 seconds for the team's doors, then answers an error with nothing kept (email and other webhooks a 500, Telegram a 500, where it used to answer 200 and lose the delivery for that team; Slack and WhatsApp were already acknowledged, and their row retries without spending an attempt). A keep waits at most 3 seconds for a row lock. An upgrade waits at most 3 seconds for the doors, then answers `blocked`, "try again", with nothing moved. Ending a session named `lf-doors-lock` no longer kills the process: the door it was under fails and its provider retries.
- An automation on a language release the platform carries shows its picture, drawn by its own release, and its authors are taught that release: `readHandbook`, `searchLanguage`, `showExample`, `getStarted`, `listConnections` and `describeConnection` take `automation`. `upgradeAutomation` says what moving changes (`changes`), and what the automation does until then, as the language versions registry says it. `validateAutomation`, `saveAutomation` and `editAutomation` answer with the same `languageHelp` note as `getAutomation`.
- An image (png, jpeg, gif, tiff, bmp, webp) is now read through OCR by `extract` and `File.read`, where it used to be skipped as an unsupported type; needs `@listen-fire/file-text` with `ocrImage`. Each read costs $0.0015 a page, shows on the run as `service:google.document_ai` and counts against `MOVEMENT_MAX_RUN_COST_USD`. An image with no text is unreadable (`no_text`) and is still paid for. With no Document AI configured it is unreadable, saying so. A run past its cost cap while reading any file now stops at the cap, rather than reading the file as unreadable and going on. A run pinned to a carried earlier release reads files as it did: it skips images, and reading past its cap leaves the file unreadable and the run going on.
- An automation pinned to an earlier release line (0.12, 0.13 or 0.14) is refused by name at deploy, listed by the deploy check, and its team told, as for 0.12 before; one upgrade moves it to 0.15, applying every rewrite the language marks safe on the way (0.13's settings listen, 0.14's `?.` through a value that may be missing, 0.15's `Text.lower(…)` for `LOWER(…)` inside a walk). A `lazy` holds the pin until the author replaces it, even when every fix is asked for.
- Airtable listens narrowed by base or table now save and fire on the platform host: it lists the bases a listen's `Bases`/`Tables` WHERE matches, subscribes `Changes` once per matching base, and the judge fires each change from the base and table it carries — re-listing the bases on a clock (a base made or renamed) or a pushed member change, suspending a listen over the scope limit, and keeping the bases it had when a listing fails. Saved 0.12 Airtable automations (upgraded to `Id` filters) fire too.
- The handbook sections of `fetch_url`, `web_research` and `research` read a field off an extraction that may find nothing as 0.14 writes it: `detail?.summary`
- The automation connector offers `showExample`, which the 0.15 handbook's front page names: a few checked lines doing what the words ask (the language's micro examples, as `listen-fire example` serves them), or every example's intent with no words. The cron and manual handbook chapters are the language handbook's own text.
- The language core is at 0.15.1 (the catalog block), on the language's compatibility key 0.15 (the language's CHANGELOG, 0.14.0 to 0.15.1; `docs/language/migrating-to-0.14.md` and `migrating-to-0.15.md` there). Every `@listen-fire/*` package moves to its own npm latest (`affinity` 0.14.1, `airtable` 0.14.0, `google-sheets` 0.13.0, `handbook` 0.15.1, `slack` 0.13.4; `system` stays the platform's own); the `fake-channels` image's `FAKE_CHANNELS_VERSION` is 0.13.2. A module's core slot can no longer be `loopGuard` (0.14 retired the slot).
- The Adapters and Credentials pages show the line a program writes to use each one, in 0.13.1's spelling: ``connect `@lf/attio` `` (the platform's own modules `connect #kg`), and ``connect `@lf/attio` using <name>`` for each credential, in place of 0.12's `import { … } from adapters` and `from credentials`. The audit trigger check (CI) treats 0.13's store tables as engine state, as it does `work` and `event_receipt`.
- The language core is at 0.13.1 (the catalog block), on the language's new compatibility key 0.13 (the language's CHANGELOG, 0.13.0 and 0.13.1; `docs/contracts/platform-adoption-0.13.md` there lists what a host changes). Every `@listen-fire/*` package moves to its own npm latest (`module-kit` 0.14.0, `system` stays the platform's own); the `fake-channels` image's `FAKE_CHANNELS_VERSION` is 0.13.1. The adoption lands in slices on top of this pin.
- The store keeps listen-fire 0.13's tables (waits, the arrival log and its re-send window, the write ledger, listen states, unjudged arrivals, releases, a delivery's request; a delivery's source may be `poll`). The in-process run host serves 0.13's run host store, and a run's waits are deleted with the run. The store slot module a cloud `listen-fire` calls serves 0.13's methods; runs, receipts and waits take a team; `callbacks.*`, `correlations.*` and `records.closeRun` are gone.
- The platform's `@lf/system` module has 0.13's shape: one polled `Events` edge narrowed by `Kind`, with `Wait Lost Its Record` and `Arrival Not Judged`. The ask module's `Response` edge is listenable: a wait on an ask is keyed by its id.
- Upgrading an automation pinned to an older release line (0.12) rewrites it as `listen-fire upgrade` does: safe fixes applied, the rest listed, all of them with `applyAllFixes`; an unapplied rewrite holds the pin, and so does a warning that the automation may now do something else (a field whose meaning changed, an awaited value captured, a wait that may hang) until the author has checked it and upgrades with `applyAllFixes`, as `listen-fire upgrade --all` does since 0.13.1. The checker for pins 1 to 4 reads 0.13's catalog; a settings listen's keys, formats and fired types are no longer checked there, since a 0.13 catalog does not describe them.
- Callbacks are gone, with the language's `callback(…)`: the `/api/cb/<id>` door, a callback button's tap on Slack, Telegram and WhatsApp, the `fire_callback` work, and the run inspector's list of a run's callbacks. A tap on an ask's answer button works as before. The deploy's migrations fail no run and withdraw no ask: the callback and correlation tables stay, with the runs parked on them, because the platform keeps running automations pinned to 0.12 beside 0.15.
- Run now is an arrival on the manual unit's `Invocations` (`listen to manual-[:Invocations]-> fire f`), judged by the automation's one manual listen and kept as a delivery before the caller hears the run id; a retried request with the same id is the same run. An inbound delivery's runs start as soon as a worker drains, not a minute later.
- The old capture path is gone: no event is matched to a trigger on its own, no `trigger_event` receipt is written, and a stored receipt can no longer be replayed (a replay of a kept delivery through one listen replaces it). The `trigger_event` receipts and a run's link to its receipt stay, and the migrations leave an event still queued at the deploy (`dispatch_event` work) queued, for the automations still pinned to 0.12. The loop guard's rate floor holds a run's queued row and retries it, rather than re-queuing a receipt.
- Polls are per listenable edge (adapter protocol 2.6): every listen on one polled edge of one connection, with the same filter its module takes, shares one poll and one cursor, and what it finds is kept as a delivery judged by those listens. A schedule is such a poll: `listen to cron-[t:Ticks WHERE t.Schedule == "0 9 * * 1"]-> fire f` (a 0.12 `listen to timer { schedule }` is upgraded to it). The first poll of a new listen only arms; nothing it finds then fires. The cron scheduler and the settings poll (`fire_cron`, `cron_reconcile`, `poll_source` work rows) are gone; the deploy deletes their rows.
- Subscriptions are per listenable edge (adapter protocol 2.6): every listen on one pushed edge of one connection, with the same filter its module takes, shares one webhook subscription, registered with `ensureEventSubscription({ edge, filter, callbackUrl })`, and what arrives at its URL is judged only by those listens. A webhook a 0.12 listen registered is removed, never renewed: after the deploy, the platform's retry (every five minutes, `listen_subscription_retry`) removes them team by team, and asks again for any subscription a source refused.
- `@lf/system`'s `Events` reads each team's own facts on 0.13: failed runs (the platform's and a cloud `listen-fire`'s), runs paused at their cost limit, waits whose record was deleted, releases the deploy applied, and arrivals a listen could not judge (each naming the run whose write caused it, as listen-fire's do, when a run's write did). An event about a run is never told to the listen that started that run. `Validation Issue` and `Deprecated Version` are what the deploy check found of each saved program: one that does not validate under the running release (its `Version` is that release, its `Reason` what stands in the way, naming its pin) and one pinned to a deprecated language version (its `Version` is that pin).
- The catalog no longer grafts a listen's event address onto an adapter's schema; a listen's type is its listenable edge's landing, read from the module's own description. A remote module's manifest carries `listenSettingsBecome` (how an upgrade rewrites a settings listen onto one of its edges); a manifest stored with 0.12's `subscribableEvents`, `defaultSubscribedEvents` or `listenConfig` still installs, and those keys are dropped. The agent catalog no longer lists listener-config keys.
- Every inbound delivery keeps the request it came as, for replay: its body and query without the fields its module redacts, only the headers its module declares (never one that may carry a credential), and the arrivals it brought. A poll, a module's push, WhatsApp and email keep the arrivals they read instead. A replay puts one kept delivery through one listen again (the activity list's Replay, and the automation connector's new `listArrivals` and `replayDelivery` tools); a listen that ran the arrival before runs nothing unless forced. A kept request is shown only to a team admin who asks for that delivery (tRPC `showDeliveryRequest`), and each read is recorded (`automations.delivery_request_read`, kept when the delivery goes). `pnpm tg:prune` now forgets kept requests at the runs' retention and deletes the deliveries no unfinished run still needs.

- A schedule fires on time: `listen to cron-[t:Ticks WHERE t.Schedule == "30 8 * * 1-5"]-> fire f` runs within a moment of 08:30, where it ran up to a minute late. A poll's answer may say when its edge is next worth polling (adapter protocol 2.7, `pollAgainAt`); the platform polls the edge then when that is sooner than its interval, never sooner than a second after the poll, and the cron unit answers its next tick, on the arming poll too. An answer whose `pollAgainAt` is not an instant is refused by name and its cursor is not kept. A tick missed while nothing ran still fires once.
- The inbound address is one box every team shares, told apart by the plus-suffix mail is sent to (`Key`). A listen on it must name its key (`listen to inbox-[e:Emails WHERE e.Key == "deals"]-> fire f`): one that names none, or only the box itself (`e.Key == ""`), is refused at save by name. Mail sent to the box with no key is dropped with a logged reason; mail with a key goes to the sender's team whose listen names it (a Mailgun message is routed by the address it was delivered to before its headers, as its `Key` is read). Airtable's webhooks are refreshed as the edge they serve; a webhook a 0.12 listen registered is not refreshed (the subscription retry removes it). Telegram's shared bot reads each update's arrivals once, through the module.
- The loop breaker replaces the echo drops. Each record write a run sends is kept in the write ledger with the run's place in its chain of writes and arrivals; an arrival on a record a run wrote within the loop window (`LOOP_WINDOW_SECONDS`, default 20) continues that run's chain, and the listen whose arrival would start run `LOOP_DEPTH` + 1 of a chain (default 10) is paused, by name (`LISTEN_LOOP`). A paused listen runs nothing and counts what it held. The automation's listeners show it, and one the loop guard paused, as Stopped, with why and how many arrivals it held; Resume there, or the automation connector's new `resumeListen` tool, clears both pauses, and a replay puts a held arrival through again. `listAutomations` and `getAutomation` give each listener's `paused`. A run's chain is kept on its row (`trigger_run.chain`). The workspace token echo drop and the `suppress_self` consult are gone, and with them the token registry it read (connecting Attio no longer asks Attio which token it is; `automations.platform_owned_token` stays, for automations pinned to 0.12); the loop guard's rate and budget floor stays.
- An automation written for an earlier release (a 0.12 pin) stops firing at the deploy: the deploy check lists it under its own heading ("Written for an earlier release"), removes its listens, and tells its team which of its automations stopped in the release notice (`Release Applied`); upgrading the automation provisions them again. A tap on a button an automation wired to a callback before 0.13 is answered, on Slack, Telegram and WhatsApp, saying the button no longer does anything and the automation needs upgrading.
- The knowledge graph and Valuations are listened to on a record's `Changes`, as Attio's and Airtable's are: `listen to graph-[t:\`Support Ticket\`]->-[c:Changes WHERE c.Kind == "updated"]-> fire f`, `listen to vals-[e:\`Legal Entity\`]->-[c:Changes]-> fire f`. A change says what happened (`Kind`: created, updated, deleted), what moved (`Changed Fields`) and the record as the change left it (`Current`; Valuations also the row before, `Previous`); `Record` walks to the record as it is now. Each change names the record it is about, so a run's own write that comes back continues its chain in the loop breaker. A listen on the graph's `Record Change`, or with Valuations' `events:`, is a 0.12 settings listen and stops at the deploy (the Valuations upgrade rewrites `events` onto `Kind`; a graph listen's `type:` is left for its author). A Valuations listen's webhook now takes every entity's changes. The graph's change events carry an id, so one run's two writes to a record are two changes.
- The story view's trigger card shows what its listen hears, the traversal as the author wrote it (`crm-[:Deals]->-[c:Changes]->`), under its sentence.
- A knowledge graph node bridged to a provider's record is refreshed again when the provider reports a change to that record: from the record each arrival of a webhook delivery is about (`about`), once per record and delivery. Since 0.13 the refresh read 0.12 events, which modules no longer report, so no bridged node was refreshed.
- A run a listen fires is credited to whoever caused it again (listen-fire 0.13.1, adapter protocol 2.7): a Slack message, reaction or button press, an email, a Telegram or WhatsApp message, a Granola meeting or an Attio change names who acted on its arrival, the run reads `@actor_*` from it, and `@user_*` is the team member it resolves to. A gated source (Slack) runs only for a registered member, as before; a module that offers no candidates of its own is asked about the arrival's actor. The platform's own email arrival names its sender, so mail from a member to a key runs again (it was refused since 0.13.0), and a stranger's mail to a public inbox runs as whoever claimed the key the mail was sent to. A Mailgun message's signing fields (`token`, `timestamp`, `signature`) no longer reach its record, a run, a kept delivery or a quarantined email.
- A program connects a system as the handbook teaches (listen-fire 0.13.1): a module installed from a package by its package's name (``chat = connect `@lf/slack` using team_chat``, ``connect `@lf/ask` ``), the platform's own by `#` and its key (`graph = connect #kg`). The short name (`connect slack`) is refused with that spelling as the fix; an automation that imports its adapter (`import { slack } from adapters`) still checks as written under a 0.13 pin. The new automation's starter, the connections digest (`getStarted`, `describeConnection`), the agent catalog (`writtenAs`) and the platform's handbook sections write it that way.
- A listen through or onto a union is watched (listen-fire 0.13.1): ``listen to crm-[:Funds]->-[:Advisors]->-[c:Changes]-> fire f``, where an advisor is a Company or a Person, fires on each company's and each person's changes. It is one listen everywhere it shows: one trigger row and pipeline, one receipt namespace, one pause, one line among the automation's listeners. Each member's last edge is subscribed or polled as its own record type declares it, and two members on one edge share one subscription or poll. A listen whose member has a hop only listen-fire can resolve is refused at save by name, as one with no union is. A save now describes every type a listen's traversal passes through, so a listen through a reference to several record types checks without those types being named elsewhere in the file.

## [0.12.13] - 2026-10-29

The platform release that matches the language's 0.12.13, whose command is now `listen-fire` (formerly `lf`). The language's 0.12.12 was never adopted on its own: this release takes both. It also adds public inboxes and takes Tiny's document source fixes.

- `@listen-fire/web` 0.12.7 and `@listen-fire/files-s3` 0.12.7: document sources wait for each source's own ready signal rather than the page load (a DocSend deck held past 30 s by trackers is no longer lost); a failed crawl's alert survives a screenshot that can't be stored; DocSend's cookie banner stays off the gate and the slides; Papermark decks are captured page by page like DocSend; an S3 upload whose source dies aborts instead of hanging. Ported from Tiny's fork.
- Public inboxes: a team can claim one inbound email key so it takes mail from anyone, not only from its members (a deal inbox). Mail to a claimed key goes to that team whoever sent it; the run acts as the sender when they are on the team, otherwise as whoever claimed the key. One team per key, and a claim on a key another team holds is refused. Claim through the automation connector's `claimPublicInbox`, `releasePublicInbox` and `listPublicInboxes`, the API's `/api/v1/automation/inboxes`, or the operator CLI's `public-inbox`. Every other key is routed by its sender exactly as before. See [`deploy/SELF_HOSTING.md`](deploy/SELF_HOSTING.md).
- An email listener's run now executes as the person its message resolves to: the sender when they are on the team, otherwise, on a public inbox, whoever claimed the key. That is the user the automation already read (`@user_*`). It used to execute as the listener's author, else the team's longest-standing member with write access, so a run's services and its `@user_*` could be two people. A run whose message resolves to nobody, and every listener that is not email, acts as before.
- Upgrading from a fork that opened an address with `from: "anyone"` on an email listen: the migration claims each such key for its team (acting as the automation's author, else its last saver still on the team), so the mail keeps arriving with nothing to do and no automation's text is rewritten. A key two teams opened, or with nobody to act as, stays unclaimed and is counted in the migration's log. Under language versions 1 and 2 that `from` key is now a warning rather than an error, so those automations keep running; from version 3 it is an unknown key, as it always was.
- The language core is at 0.12.13 (the catalog block), taking the language's 0.12.12 and 0.12.13 (the language's CHANGELOG). Pinned on their own latest: `anthropic`, `attio`, `judge-llm`, `postgres-limiter` and `wake-cloud-tasks` 0.12.7; `fake-channels`, `handbook` and `whatsapp` 0.12.8; `gmail` and `module-kit` 0.12.10; `mcp` 0.12.11. Every other `@listen-fire/*` package stays on its own latest, unchanged; the `fake-channels` image's `FAKE_CHANNELS_VERSION` is 0.12.8. The language's new `github` and `stripe` modules are not installed.
- The language's command is now `listen-fire`, formerly `lf` (the language's CHANGELOG, 0.12.13). Only the binary's name changed: `@lf/*` module names, `lf.yaml`, `.lf/`, the `LF_*` variables, the `lf` Postgres schema and the `lf` team engine are as they were. Operators running a cloud `listen-fire` beside the platform: install it again and rename `lf` in container commands and scripts. `LF_BIN`, in the conformance checks of [`deploy/SELF_HOSTING.md`](deploy/SELF_HOSTING.md) and the dev-loop verify scripts, now names a `listen-fire` binary and defaults to `listen-fire` on PATH.

## [0.12.11] - 2026-10-27

The platform release that matches the language's 0.12.11. The language's 0.12.10 was never adopted on its own: this release takes both (the language's CHANGELOG, 0.12.10 and 0.12.11).

- The language core is at 0.12.11 (the catalog block). Pinned on their own latest: `airtable`, `fake-channels`, `google-drive`, `handbook`, `slack` and `whatsapp` 0.12.7; `module-runtime` 0.12.8; `gmail` and `module-kit` 0.12.9; `mcp` 0.12.10. Every other `@listen-fire/*` package stays on its own latest, unchanged; the `fake-channels` image's `FAKE_CHANNELS_VERSION` is 0.12.7. The workspace's own packages carry 0.12.11. Adapter protocol is 2.4 (the language's CHANGELOG, 0.12.10). The language's new store method `runs.rerun` (`lf runs rerun`) is not served by the platform's store slot yet; `lf`'s other store calls are unchanged.
- Operators: the new Airtable module asks Airtable for whole rows (previous values and every field's current value), so each existing Airtable webhook is registered anew once, with a new id and secret, on its next reconcile. Nothing to do.
- The store and movements slots' manifests state protocol minor 0, as the language's 0.12.10 asks: a manifest states the minor it needs its host to speak, never what its methods offer (they stated 2 and 1). A remote adapter stating a minor up to 4 now installs (it was 2). Operators: nothing to set.
- `@listen-fire/gmail` (0.12.8 and later) knows a third scope, `gmail.compose` (drafts). A delegated mailbox asks for a compose token only when a draft is written; the platform's sign-in does not offer drafts yet, so a draft written to a mailbox without the scope fails naming it. Reads and sends are unchanged.
- Fixed: a call to Jev, the entity judge behind `JEV_ENTITY_RESOLUTION`, is priced at $0.042 per million input tokens (output free). Before, it recorded zero cost and counted as free against a run's cost cap. Operators: nothing to set.
- Fixed (movements pinned to versions 1 to 4): a field read off a name bound to a walk reads the records the walk landed on. After `walked = c-[:round]->`, `walked.stage` is the stage, where it read as empty while `c-[:round]->.stage` read it. Movements pinned to a release run on the language's engine and have the same fix from the language's 0.12.10.
- Fixed: a movement whose event type pins nothing (`function stamp(ev: <crm-[e:`Webhook Event`]->>)`) is typed against the event as its system describes it. Before, the platform split it by action, and walking an edge that needs a live record (`ev-[company:Companies]->` on Attio) was refused with `MOV_NARROWING`; the language's shipped Attio example was refused at save. A type that pins a table, or an action, is narrowed as before.
- MCP servers are off by default, behind a new switch, `MCP_CONNECTIONS_ENABLED` (set `true` to turn them on; read once when the API starts). Off, the platform does not register the `mcp` module, the connect form and the connect link (`connectSystem`) offer no MCP server, the catalog lists no `mcp` adapter, and a movement that imports `mcp` fails validation as any unknown adapter does. An MCP connection already stored is left in place and unused. A firing of a movement that imports `mcp` fails, naming the switch. On, behaviour is exactly as described under 0.12.9. The public-address guard and the shared limiter stay in force either way. See [`deploy/SELF_HOSTING.md`](deploy/SELF_HOSTING.md).

## [0.12.9] - 2026-10-27

The platform release that matches the language's 0.12.9.

- The language core is at 0.12.9 (the catalog block). Every other `@listen-fire/*` package stays on its own latest, unchanged.
- MCP servers (off by default: set `MCP_CONNECTIONS_ENABLED=true`, see 0.12.11). A team connects any remote MCP server (streamable HTTP) as an `MCP server` connection: its URL, a token, and optionally the header the token goes in. The module is `@listen-fire/mcp` 0.12.8, loaded in process like the other bundled modules. Each connection is one server and is typed by that server's own tools, read when the connection is described: a tool that changes things is a type a movement writes, its answer read off the write; a read-only tool is a type it reads, its arguments pinned with `==` in the read's `WHERE`. Two connections in one team are typed each by its own server. Connect it in the app, or through the connect link the agent's `connectSystem` mints (a key-entry form). Token only: a server that signs in only with OAuth cannot be connected yet, because the platform has no place for a team's own OAuth app on a bundled module. Credentials of the new type `MCP` (migration `20261027_090000_mcp_external_service_type`). The platform serves them to `lf` as the module's `mcp_token` credential.
- Security: an MCP connection's URL comes from a user, so the API reaches it only over https and only at a public address. A host that is, or resolves to (any one of its addresses), a private, loopback, link-local, carrier-grade NAT, multicast, unique-local IPv6 or reserved address is refused before any request, as are the cloud metadata addresses (`169.254.169.254`, `fd00:ec2::254`, `metadata.google.internal`) and an IPv4 address written inside IPv6 (mapped, NAT64, 6to4) that would be refused itself; the connection is opened only to an address checked as it opens, so a name that resolves differently the second time is refused too; redirects are not followed, in development either. The connect form refuses an http URL before storing it. Plain http to `localhost` is reached only when `NODE_ENV` is `development` or `test`. The CSV import's guard and this one share the address rules (`apps/api/src/lib/net`).
- Each request to an MCP server counts against `REMOTE_ADAPTER_MAX_CALLS_PER_RUN` (default 2000), the per-run ceiling a remote adapter's calls count against; one tool call is about three requests. Each also asks the shared limiter first, so a server that answers 429 holds that connection's next requests on every instance for as long as its `Retry-After` says. Operators: nothing to set.
- Dev loop: `pnpm dev:mcp serve | connect | setup` serves a fake MCP server, connects it for the dev-loop team through the connect link, and saves a movement that calls its tools.

## [0.12.8] - 2026-10-26

The platform release that matches the language's 0.12.8.

- The language core is at 0.12.8 (the catalog block). Modules pinned on their own latest: `module-kit`, `module-runtime` and `affinity` 0.12.7 (moved in the language's 0.12.7); `gmail`, `evertrace`, `dealroom` and `granola` 0.12.7 (they now label their poll events). Every other `@listen-fire/*` package stays at 0.12.6, its latest. The workspace's own packages carry 0.12.8. Operators: nothing to set.
- A cloud `lf` can listen to the platform's own events. The platform serves the `system` adapter (Run Failed, Validation Issue, Deprecated Version, Release Applied) to `lf` at `POST /api/v1/system/adapters/system`, over adapter protocol 2, in the tenant of the system scope key's owner. Before, a movement importing `system` failed `lf check` with `MOV_IMPORT_UNKNOWN system`. A failed `lf` run is now reported as Run Failed, named by its movement file and linked to that movement's page; the listener's own runs are skipped. Operators: add the external and give it the key with `lf connect system` (the self-hosting guide, "A cloud `lf` listening to this installation's own events"); a system scope key now also carries the new `system_adapter` action.
- Fixed: a team id that is uuid-shaped but carries no RFC version and variant (the dev loop's `11111111-2222-3333-4444-555555555555`) is accepted where the platform reads one from text: the system adapter's records, the adapter push doors' team header, the Slack events door and the in-process modules. Before, the system poll and those doors refused such a team. Operators: nothing to set.
- The `system` module labels each poll event with its kind's name (`Run Failed`, `Run Paused`, `Validation Issue`, `Deprecated Version`, `Release Applied`) as its `eventType`, as adapter protocol 2.3 asks of a polled source (the language's CHANGELOG, 0.12.8). It is the name a listen's `events:` selects with, so an `lf` that narrows a listen's events by it delivers what the poll chose. The module states no new protocol minor: labelling needs nothing from the host. The platform's own dispatch of these events is unchanged. Operators: nothing to set.

## [0.12.6] - 2026-10-26

The platform release that matches the language's 0.12.6.

- The language core is installed at 0.12.6 from one place: the `catalog:` block of `pnpm-workspace.yaml` holds `@listen-fire/engine`, `@listen-fire/engine-contracts` and `@listen-fire/movement-lang` (under their own names and their `movement-engine`, `engine-contracts` and `movement-lang` aliases), and every package that uses them says `catalog:`. Adopting a core release is that block: one version per line, the same on all six.
- Every other `@listen-fire/*` package (the modules, `module-kit`, `module-runtime`, `fake-channels`, `handbook`, `model-providers` and the rest) is pinned on its own exact version. From 0.12.6 the language publishes only the packages that changed, so these versions now move independently of the core and of each other: all are at 0.12.6 today. The `fake-channels` image's `FAKE_CHANNELS_VERSION` names fake-channels' own version.
- Contributors need pnpm 9.15.9 (was 9.5.0): the root `package.json`'s `packageManager` names it, so corepack picks it up; the Dockerfiles and CI use it too. pnpm 9.5.0's `pnpm deploy`, which builds the api image, cannot install a workspace package that takes the core from the catalog. The lockfile was regenerated under 9.15.9 with no package moving version.
- Adapter protocol 2.N (the language's CHANGELOG, 0.12.6). A module's `manifest` now states the minor of adapter protocol 2 it uses, `protocolMinor`, and `lf` 0.12.6 asks a core module for its manifest before any other method and refuses one outside 2.0 to 2.2 by name. The platform's slot routes already answer `manifest` before anything else: the store route (`POST /api/v1/system/slots/store`) states 2.2 and the movements route (`/slots/movements`) 2.1, stamped by the language's slot runtime; the secrets door (`POST /api/public/lf-secrets`) states 2.0 and answers its manifest before reading the `team` setting. Installing a remote adapter refuses one that states a minor above 2, by name; the adapter handbook says so. Operators: nothing to set; an `lf` up to 0.12.5 ignores the field.

- Docs: the wake section of the self-hosting guide lists the IAM each account needs as one required list, including `cloudtasks.tasks.get` for the API and the drain job and `run.jobs.run` for the invoker. Operators: check the grants if wakes fail with a permission error.

- Fixed: the development seed (`pnpm dev:seed`) makes the user who owns the dev-loop login email a member of the dev team. On a database seeded before the email was claimed, the login and the team member were two users and every page the UI test tool opened answered 403. Operators: development only; nothing to set.

- Fixed: a work row written inside a web request's database transaction is announced to the wake only after the transaction commits, and not at all if it rolls back. Before, the drain job the wake started could look for the row before it was visible. The same rule now holds for the other after-commit notices a request registers (they also ran when the request rolled back). Operators: nothing to set.

- Fixed: shipping an automation that adds, changes or removes a cron or poll listener now asks for the schedule reconcile at once. Under the Cloud Tasks wake a new schedule was not armed until the next drain, which could be the hourly safety tick. Operators: nothing to set.

## [0.12.5] - 2026-10-25

The platform release that matches the language's 0.12.5.

- The language is installed at 0.12.5: every `@listen-fire/*` package this repository depends on, and the `fake-channels` image's `FAKE_CHANNELS_VERSION`.
- The store slot (`POST /api/v1/system/slots/store`) answers `work.enqueueIfAbsent`, which `lf` 0.12.5 requires to arm a polled listen: it queues a work row only when no row has its key, and leaves a row that exists (due, leased or dead) as it is. With it, several `lf drain` workers started at once poll a polled listen once rather than again at once. An `lf` 0.12.5 against an installation without it fails a polled listen's arm naming the method. No migration.

## [0.12.4] - 2026-10-25

The platform release that matches the language's 0.12.4.

- The language is installed at 0.12.4: every `@listen-fire/*` package this repository depends on, and the `fake-channels` image's `FAKE_CHANNELS_VERSION`. Operators: a record a library movement returns now writes back through the connection the library read it with, where a caller reusing that connection's name with another credential wrote to the wrong workspace (the language's CHANGELOG, 0.12.3). A park may now carry that connection's identity; the platform stores park state as the engine writes it, so nothing to migrate, and parks written before resume as before.
- Fixed: upgrading an automation that imports a library no longer writes the library's fixes into the automation's text. The checkers surface a library's diagnostics on the import, and kept their fixes, whose places are in the library's text; the upgrade applied them to the importer, overwriting what stood at those lines (a prompt) or appending to its end. Both the legacy checker and the language's (0.12.3) now drop them. An automation upgraded from 1 to 4 while it imported a library may hold such an edit: compare its upgrade save with the version before it.
- Fixed: the legacy checker's rewrite of the extraction keyword keeps the backticks of a field type named with a space (`` <`Pass Reason`> ``), so its rewrite parses; the language's own rewrite, which the upgrade applies, keeps them from 0.12.3. Before, the upgrade refused that rewrite with its parse error and saved nothing.

## [0.12.2] - 2026-10-23

The platform release that matches the language's 0.12.2.

- The language is installed at 0.12.2: every `@listen-fire/*` package this repository depends on, and the `fake-channels` image's `FAKE_CHANNELS_VERSION`. `lf` 0.12.2 refuses a movements module without `movements.watch`, which the slot below answers.
- The movements slot (`POST /api/v1/system/slots/movements`) answers `movements.watch`, which `lf serve` and `lf drain` require from 0.12.2: a cloud `lf` now picks up a ship, a delete, a pause or resume, or a credential change within about two seconds instead of at its next start. A movement leaving what the team is served for any reason is reported `removed`. The api holds a quiet watch for at most 25 seconds, at most four per team per process; any proxy in front of the api must allow requests longer than that. Each api process opens one extra Postgres connection of its own while it holds a watch. The migration adds `automations.lf_movements_listing` (the listing behind each watch position, deleted after a day unseen) and triggers on `automations.movement`, `automations.trigger` and `automations.external_service_credentials` that notify a per-team channel. See "When `lf` sees an edit" in `deploy/SELF_HOSTING.md`.

## [0.12.1] - 2026-10-23

The platform release that matches the language's 0.12.1.

- The language is installed at 0.12.1: every `@listen-fire/*` package this repository depends on, and the `fake-channels` image's `FAKE_CHANNELS_VERSION`. The api gains `@listen-fire/wake-cloud-tasks` (first published at 0.12.1), the module the wake shape below names.
- The editor's completion, hover and go-to-definition, and the story of a movement pinned to a release (the workbench panel and the public link), now come from the language's wasm. A movement pinned to a legacy id (1 to 4) is still served by the platform's own copy of the language, so verdicts do not change. The editor asks the api through three new `views.movement` mutations, `complete`, `hover` and `definition`.
- The agent's completions route answers a release pin with the language's ten completion kinds (`label`, `kind`, optional `detail`), where it answered the platform copy's kinds before; a legacy pin's answer is unchanged.
- A third deployment shape, the wake: with `AUTOMATIONS_DRAIN_MODE=external`, `WAKE_MODULE=@listen-fire/wake-cloud-tasks` and its `WAKE_SETTING__…` settings on the API and the drain job, each work row's due time becomes a Google Cloud Tasks task that starts the drain-once job, so Cloud Scheduler drops to an hourly safety tick. Unset, nothing changes. See "Deployment shapes" in `deploy/SELF_HOSTING.md`.
- Fixed: a poll trigger whose polls keep failing no longer wakes the drain every minute. The periodic reconcile used to re-arm a failing poll at its long-past last poll plus interval, overriding the retry backoff; it now keeps the backoff time. Under the Cloud Tasks wake this was one job start per minute per failing poll.

## [0.12.0] - 2026-10-23

The platform release that matches the language's 0.12.0. It gathers the 0.12.0 pre-releases since rc.5.

- The language is installed at 0.12.0, the release: every `@listen-fire/*` package this repository depends on, and the `fake-channels` image's `FAKE_CHANNELS_VERSION`.
- `LF_ENGINE_TEAMS` (rc.11's environment list of lf-engined teams) is retired in favour of the team's engine setting below: the api and the drain refuse to boot while it is set, naming the remedy.
- A listener whose movement has never shipped no longer fires: it is dropped as `not_shipped`, with its receipt kept replayable (see "A firing runs what shipped" below).
- A firing runs what shipped, not a draft: an inbound event, a poll, a schedule or Run now executes the movement's current version (the last save that shipped), and its file imports resolve to each imported file's current version too. Before, a firing ran the movement's last-saved text, so an edit whose save stopped to ask for confirmation, and never shipped, was what fired. A listener whose movement never shipped is dropped (`not_shipped`, its receipt kept replayable). The editor's Test run still tries the text being edited. No migration.
- A cloud `lf` can keep its runs, parks, work rows and delivery receipts in this installation's own tables: the platform serves lf's store slot at `POST /api/v1/system/slots/store` (an API key with the `system` scope; the tenant is the key owner's team). The migration adds a `host` column to `trigger_run` and `work` (existing rows read `platform`), makes `work` unique on `(host, key)`, and adds four tables. `/runs` lists lf's runs by their movement; Resume is refused for them. See "Running lf against this installation" in `deploy/SELF_HOSTING.md`.
- The platform can be a cloud `lf`'s secrets module: `POST /api/public/lf-secrets` serves `lf` the team's credentials from the encrypted store, behind an API key with the new `secrets` scope (grantable, in no key's defaults; `pnpm dev:lf-secrets-key` mints the dev loop's). `LF_OAUTH_RELAY_TARGETS` (team id to `lf serve` URL) enables `GET /api/public/lf-secrets/oauth/callback/<team>`, which forwards an OAuth redirect to that team's `lf`. A new table holds the leases that make a platform refresh wait for `lf`'s; the migration applies on upgrade. See `deploy/SELF_HOSTING.md`, "A cloud `lf` keeping its credentials here".
- A cloud `lf` can run a team's saved movements from this installation: the platform serves `lf`'s movements slot, read-only, at `POST /api/v1/system/slots/movements` (an API key with the `system` scope; the tenant is the key owner's team). It lists the team's shipped movements whose pin is the installed language and whose listeners are not paused, at their shipped text. The new `LF_ENGINE_TEAMS` (comma-separated team ids, empty by default) serves those teams to `lf` and makes the platform drop their live firings as `engine_lf`, so both never run one team's listeners; a malformed value fails boot naming it. No migration. (Retired before the release by the team's engine setting, below.) See "A cloud `lf` running this installation's movements" in `deploy/SELF_HOSTING.md`.
- The movements slot serves what `lf` can open: a movement importing a credential the secrets module does not list for the team is left out (with the movements importing it, and the api logs the names) instead of making `lf` refuse the whole session; a paused movement that a listed movement imports is listed, so the import resolves, while a paused movement nothing listed imports stays absent. No migration.
- The slot routes (`/api/v1/system/slots/store` and `/movements`) answer through the language's `answerSlotRequest` instead of a copy of its envelope rules; the responses are unchanged. No migration.
- A team's engine (the platform or a cloud `lf`) is a setting with a toggle on the team settings page, for members with full access, and `pnpm cli team-engine --team <uuid> --set lf|platform` for an installation without the web app; every switch is kept in the audit log with who made it. `LF_ENGINE_TEAMS` is retired: the api and the drain refuse to boot while it is set, so an installation upgrading from 0.12.0-rc.11 with it set never hands those teams back to the platform; once the migration has run, switch each team it lists with the CLI, then unset it. Migration `team-engine` adds `automations.team_engine`; a team's engine is not carried by `export-team`. See "The team's engine" in `deploy/SELF_HOSTING.md`.
- A team switched to `lf` gets no vendor webhooks or polls from the platform: the switch deregisters the webhooks the platform provisioned for its listeners (where the vendor's API allows; a refusal is shown on the toggle), the poll scanner skips the team, and a switch back registers them again with each poll starting afresh, so nothing `lf` handled is replayed. Inbound mail, the shared chat bots and hand-made webhooks still deliver and are dropped as `engine_lf`. See "The team's engine" in `deploy/SELF_HOSTING.md`.
- A saved movement's pin is now the language release it was written for, shown as a version such as 0.12.0; the legacy ids 1 to 4 are unchanged, and a movement saved at 5 reads 0.12.0.
- The agent tools' `languageVersion` takes the version string (for example `"0.12.0"`) and, this release only, the old integer (5 means the installed language, 1 to 4 the legacy ids); the `name` beside a `version` in their answers repeats it and goes away after this release.

- The language is installed from the `@listen-fire/*` packages on npm, version 0.12.0-rc.5; this repository no longer builds it.
- The api image starts again: rc.6's `api` and `api-slim` images exited at startup (`Cannot find module 'story-view/constants/themes'`); the platform's constants are now their own package, built into the api.
- API instances and drain passes share the model providers' limits: at boot the api (and the drain-once job) installs the language's Postgres limiter in the platform's own database (schema `lf_postgres_limiter`, `LIMITER_SCHEMA` to change it, a pool of at most 8 connections), so @lf/anthropic's 8 requests in flight are 8 across every instance, and a provider's `Retry-After` met by one instance holds the others until then. The `DATABASE_URL` role must be able to create that schema. The language is installed at 0.12.0-rc.10.
- Bright Data's limits are the shared limiter's: the SERP zone's `BRIGHT_DATA_SERP_PER_MINUTE` (default 14) is now the count across every instance and drain pass, not per process; the Web Unlocker's 10 and the LinkedIn dataset API's 4 requests in flight are likewise shared; a 429 from Bright Data (or its `Retry-After`, default 30 seconds) holds that zone's next request in every process until it passes. The limit is a token bucket (a burst of up to the per-minute number, then evenly spaced), where it was a strict rolling minute.
- The language is installed at 0.12.0-rc.10. Rate limits are now a rolling window rather than a token bucket (`BRIGHT_DATA_SERP_PER_MINUTE` still means that many requests in any minute, but a burst now waits a whole minute, not a fraction of one), and model requests in flight are counted per API key across instances. The language's packages now declare Node `>=22.23.4 <23`, so the api's Node pin (22.20.0, in the Dockerfiles, CI and `apps/api/package.json` engines) must move before an image built from these packages starts or an optional package (`@lf/files-s3`, `@lf/ocr-google`) is installed.

## [0.12.0-rc.5] - 2026-10-21

This pre-release is the last one built from the combined repository. The language now serves
version 5 only, and a pin below 5 is refused by name (upgrading automations from versions 1-4 is the
platform's). The next release splits into `listen-fire` (the language) and `lf-platform` (the hosted
product), which installs the language from these packages.

- The fake third-party services (Slack, Attio, Affinity, email, WhatsApp, the OAuth provider and the rest) are the package `@listen-fire/fake-channels`, with a `fake-channels` command (port from `FAKE_CHANNELS_PORT`). The dev loop, the demo `fake-channels` image, lf's test harness and the examples all start it from there; nothing changes for the demo's image name or port.
- Set `GEMINI_API_KEY` to call Gemini through the Gemini Developer API instead of the project's Vertex endpoint (which was returning 429s for some projects). The service account then serves only OCR and Claude on Vertex; without the key nothing changes.
- A rate-limited model call now waits as long as the vendor's retry-after asks, instead of a fixed 30 seconds.
- The movement artifact (`movement.wasm`) exports two more Rust checker answers, `check_answer` (the engine's `check.program` request as data: diagnostics, stamps, import link) and `check_compatible` (an `IS <Decl>` test of a system's record), so the JavaScript host answers both without the TypeScript checker. The artifact grows by about 4.5 KB gzipped; the parser artifact is unchanged.
- The language serves version 5 (Dancing Wren) only: the Rust parser, checker and engine, and the committed wasm artifacts, refuse a pin below 5 by name ("this automation is written in language version "Luminous Owl" (4), which this release does not support …"). Upgrading an automation from versions 1–4 to 5 is the platform's (`upgradeAutomation`), and the platform keeps reading and running those pins with its own frozen parser and the TypeScript engine; `lf upgrade` rewrites version 5 files only. Both artifacts shrink (movement.wasm 1,288,555 → 1,272,392 bytes gzipped; movement_parser.wasm 366,623 → 363,328).
- Identity matching treats blank text as no key at every language version. A run pinned to version 1 (Quiet Heron) used to match an empty identity field against another empty one; it now decides as version 5 does, so a blank never matches and never selects a record on its own.

## [0.12.0-rc.4] - 2026-10-20 (pre-release)

A third pre-release of the 0.12 line, published the same way as rc.2 and rc.3.

### hover

- The platform's WhatsApp number door saves each message durably before acknowledging Meta, so a restart, deploy or frozen instance no longer loses it; Meta's resends never dispatch twice. The WhatsApp module's events now carry the message id as their idempotency key, so lf also runs a resent message once.

- lf reads a PDF's text layer in a short-lived child process (30 s, 64 MiB input, a 2 GiB memory limit on Linux), so a malformed or hostile PDF can crash only that child, never `lf serve`. Such a file is reported unreadable; it is not sent to paid OCR.

- **A new core slot, `ocr`**, empty by default. With it filled, lf reads a born-digital PDF's own text and sends scans and images to the slot, so `extract()` reads screenshot decks with no change to the movement. `@listen-fire/document-ai` fills it with Google Document AI; the models module's `models_ocr` entry fills it with Gemini. Plugins reach it through `ctx.ocr` (the dealflow URL plugin now reads screenshot PDFs). Each read counts against the run's cost cap. Both modules, and `@listen-fire/models`, ship in the lf release bundle and the lf image.

- **`@listen-fire/models` fills lf's models slot with Gemini, OpenAI, Anthropic or Vertex**, mapping movement model names as the platform does (`model_map` setting). Models modules may publish their prices (`models.prices`). lf refuses a call the run cannot afford before making it, and under a cost cap that refusal pauses the run (`lf resume` carries on) instead of failing it. lf refuses an answer that used tokens but reports no cost. `judge-llm` runs as lf's judge on any vendor, through lf's models door.

- The Slack app's events and button doors now save each delivery before acknowledging it. The work runs from the queue, so a restart or a frozen instance no longer loses it, and a Slack retry never dispatches twice.

- Hover in `.mvt` files leads with what the adapter or plugin says about itself, then the record's fields and where a walk can go next. Comments get no tooltips, and plugin package names get one. Adapters, record types, fields, edges and plugins may send an optional `description`, which the catalog snapshot carries (still contract version 1). The built-ins reference now lives with the language (`crates/movement-language/src/builtins.md`); the handbook reads it from there.
- A Zed extension for movement files (`editors/zed`), launching `lf lsp`.

## [0.12.0-rc.3] - 2026-10-20 (pre-release)

A second pre-release of the 0.12 line, published the same way as rc.2: images at this tag only, npm under `next`, a pre-release GitHub release, docs under `/docs/next/`.

### rc3-build

- **lf in the cloud.** `lf serve --doors-only` (`LF_DOORS_ONLY=1`) is for compute billed by the request. It runs no drain. `/hooks` and callback links queue their work and answer 202, listing what they queued; a drain (`lf drain`) runs it. An unrecognised `LF_DOORS_ONLY` value is refused.
- **A new `wake` core slot**, empty by default. After queuing work, and only once the write has committed, lf tells it "ready now" or "ready at T", so whatever starts lf's workers (such as a cloud task queue) can start one then. A failed wake is logged and the work stays queued. Its wire and conformance cases are in `docs/contracts/wake-slot.md` and `lf --contract-wake-slot`. A core module reached only at its `url` now passes the manifest check.
- **`@listen-fire/s3-files` (`@lf/s3-files`)** fills the files slot with an S3-interface bucket (AWS S3, Google Cloud Storage, Cloudflare R2, MinIO). Its credentials live in lf's secrets.
- **`@listen-fire/postgres-limiter`** fills the limiter slot from Postgres, so many lf workers share one count. Permits expire on the server, and its tables live in their own schema.
- **The lf cloud image carries both slot modules** (`s3-files`, `postgres-limiter`) with ready install entries, so a deployment needs nothing from npm. Neither is a default. The image build also works again: it now copies the Rust module example and reads its own ignore file, since the repository one leaves out `crates`.
- **Rate limits can count a module's own provider requests, retries included.** A module that declares `hostLimits: true` (never inferred from `limits`) asks lf's limits door before each request: through `ctx.fetch` in the TypeScript kit, or `ctx.permit()` in the Rust kit. lf then stops counting the call itself. This is an additive change within adapter protocol 2. Declare `hostLimits` only if every provider request goes through the kit; otherwise lf counts each call once, as before.
- **lf: a crash no longer leaves run state half written.**
  - A park, an event's receipt with its run, and an inbound delivery's cursor with its queued work are each written in one transaction. The store contract gains `parks.commit`, `events.startRun` and `inbound.keepDelivery`.
  - A run whose worker died is failed with "worker lost: lease lapsed". Drains check for these every 30 seconds.
  - A failing queue row backs off from 30 seconds to an hour, then gives up after 10 attempts and fails its runs (Postgres migration 5).
- **The legacy pipelines are gone.**
  - Dropped: pipeline configurations, inputs, outputs and message types, the dealflow pipeline, and the output-run tables, with the columns that pointed at them.
  - Also removed: the pipeline-runs usage limit and the per-pipeline LLM usage view.
  - Saving a movement no longer needs a pipeline configuration. A deploy applies the drop.
- **lf: a movement's return value is its run's output**, as a cron job's is. Every run records it in its history, capped at 64 KiB of JSON; a returned file is kept as a reference. `lf run`, `lf resume` and `lf call` print it, and `lf runs show` and the `--json` documents carry `returned`. Runs that events start send it nowhere, and no door ever answers with it. `@lf/postgres-store` adds migration 6: run `lf connect @lf/postgres-store` to migrate.
- **Breaking (lf): lf refuses to read a `secrets.yaml` that group or other users can read**, the way ssh refuses an open private key. This applies to the project file, `~/.config/lf/secrets.yaml` and `LF_SECRETS_FILE`; Unix only. The error names the file; fix it with `chmod 600 <path>`. Files lf writes are always 0600, and the `LF_SECRET__*` env vars are unaffected.
- **Breaking (lf): `{lf}` in a module's `lf-external.yaml` env now means the module's own folder**, `.lf/externals/<name>/`, not the project's `.lf`. A manifest that wrote `{lf}/externals/<name>/x` should now write `{lf}/x`.
- **The deploy check no longer moves a saved automation onto a newer language version.** It reports the automations that validate clean under the newer version as ready to upgrade. Only an explicit upgrade moves the pin: `lf upgrade`, or `upgradeAutomation` over MCP.
- **Extraction graphs, extraction plugins and the `/enrichment` page are removed**, along with the admin trigger-events page. Movements are now the only automation into the knowledge graph. A deploy drops their tables.
- **Removed: the in-platform agent** (the assistant panel, the model onboarding chat, `/v1/system/conversations`, `pnpm dev:chat`). Use your own agent over the MCP connectors; every MCP tool is unchanged. Conversation history tables are kept, read-only.
- A GET to a webhook door answers 404, as before, unless its provider checks its own inbound (Meta's handshake).
- The lf crate ships its own copy of the model price table, so `cargo publish` works. The published crate set now includes `listen-fire-module-wire` and `listen-fire-module-kit`. The Chromium image ships Noto fonts.

### merge-3

- `ctx.kv.compareAndSet` is atomic everywhere: on the platform an ask or a grant is written by one conditional statement, and the file kv (`MODULE_STATE_DIR`) writes under a lock file, so processes sharing the directory never lose a write.
- A models module's `models.call` answer carries `usage` (the tokens it spent), required; lf reports it as the call's usage and refuses an answer without it, and the module's `cost` counts against `maxRunCostUsd`. lf's own models module served over the wire honours `maxTokens`.
- The store contract gains `processes.list` and `processes.swap`: the module processes lf started, written by compare-and-set on the list's version, so two lfs on one store never overwrite each other's entries (SQLite, Postgres migration 4, the HTTP store wire, the Rust kit's Store trait). Postgres migration 3 stays retired.
- The platform's webhook door knows whether a remote install checks its own inbound from the install's stored manifest, so an unsigned delivery to a host-verified install is refused without resolving the module.

### kit-contracts

- `@listen-fire/module-kit` no longer depends on `@listen-fire/engine`. What a module is written against now lives below the engine: the runtime-neutral contract in `@listen-fire/engine-contracts` (the adapter contract and its manifest, the catalog's schema types and positions, the Expression vocabulary, plugins as data, model names, the team header), and what a Node host shares with its modules in the new `@listen-fire/module-runtime` (a live adapter's file bytes as a stream, the secrets family with OAuth 2 refresh and connect, the in-memory vault, the browser slot, the queue). The engine's public entries re-export both, so existing imports keep working; module tags and type ids are unchanged.

### i-procs

- lf starts a module's process only when a run or check needs one (only the externals the movements import), keeps it up while used, and stops it after `moduleIdleTimeout` seconds unused (lf.yaml, default 300). A crashed module starts again on its next call; one call may take `callTimeout` seconds (default 600). First-party `@lf/*` modules and any marked `trusted: true` in their `lf-external.yaml` share one Node process (`serve-module` now serves several modules, each under its own path, with `MODULE_MOUNTS`); every other module gets its own. Module processes exit with lf, and ones a killed lf left behind are stopped on the next start (tracked in the store). `runtime: node 22` in `lf-external.yaml` is checked before a module starts (a served module defaults to node 22). A local module runs with your permissions: there is no sandbox yet.
- `lf lsp` reads the catalog again when a file is saved, and when a module process lf started ends on its own (a crash, or a module reloading itself): the read starts it again, so the editor sees the restarted module without restarting the language server.

### i-rustkit

- **Modules in Rust: `listen-fire-module-kit`** (`crates/module-kit`). A trait per module kind (`Adapter`, `Plugins`, and the core slots `Store`, `Limiter`, `LoopGuard`) and a `Host` that serves one or several of them over adapter protocol 2 HTTP, each at `/<name>`, on loopback TCP (`PORT`, prints `listening <port>`) or a Unix socket (`--socket`/`LF_MODULE_SOCKET`). A host is its own process; lf reaches it as any module server (`url:` in `lf-external.yaml`). Example: `examples/rust-module`.
- The protocol's envelope, JSON in JavaScript key order and every result's schema check move from lf into `listen-fire-module-wire` (`crates/module-wire`), which lf and the kit share. No behaviour change in lf.
- A Rust module host that lf starts by `command:` exits with lf, as serve-module does (`LF_EXIT_WITH_PARENT`: its stdin closing, or being re-parented to init).

### i-wire
- One transport for every module kind: every core slot (store, models, judge, files, limiter, loopGuard, browser) speaks adapter protocol 2's HTTP — a Unix socket on the same box, loopback TCP without one, HTTPS for a remote module (`url:` in lf-external.yaml) with per-install outgoing auth (a Google identity token from the metadata server, or a static bearer). The store, limiter and loop guard stdin/stdout JSON-RPC wire is retired; `lf --contract-<slot>` servers speak the wire on `--listen`. New slot methods for models (no streaming), judge, files and browser (docs/contracts/*-slot.md, shapes in `engine-contracts/slots`), with conformance suites (`movement-engine/public/module-wire`) run against lf's built-ins.
- `ctx.kv.compareAndSet(key, expected, value)`: write only if unchanged (memory, file and the platform's kvs). serve-module listens on `MODULE_SOCKET` and prints `listening unix:<path>`.
- A core slot's module that lf starts (store, models, judge, files, limiter, loopGuard) is started as every other module process is: on its first call, stopped when idle, started again after a crash, on a Unix socket that stays the same across restarts. A browser module is started with the session and held, since the modules lf hands it to call it directly. serve-module's shared host listens on `MODULE_SOCKET` too, each module at `http+unix://<socket>/<path>/`.
- The Node module-wire client, server and starter live in `@listen-fire/module-runtime/module-wire` (movement-engine's `public/module-wire` re-exports them), so the module kit reaches the browser over the wire without depending on the engine. `lf --contract-<slot>` exits with its parent under `LF_EXIT_WITH_PARENT`, which the Node starter now sets.

### i-inbound

- A module can check its own inbound requests (protocol 2, additive: `inbound.scheme: module` with the `checkInbound` method). The host hands it the raw request and sends its answer: the events, a refusal, or a reply such as a handshake. The platform's webhook door and `lf serve` use it when a module declares it, and the door takes GET for such a module; declared signature schemes are unchanged.
- `lf` can now receive email and WhatsApp. `@lf/email` takes Mailgun and Resend deliveries at `/api/public/webhook-sync/email/<install>`, and `@lf/whatsapp` answers Meta's verification handshake, checks Meta's signature and reads inbound media by Meta's id.

### i-plugins

- **Plugins are keyed by module and name.** Two modules can each serve a plugin of the same name: `@lf/pdf` and `@lf/web` both have a `render`. Movement syntax is unchanged: ``import { `@lf/web` as web } from plugins``, then `web.render(…)`. A bare import of a name that two packages serve (`import { render } from plugins`) is refused, naming both packages and the package import to write instead; a bare name only one package serves works as before, so saved movements on versions 1 to 4 run unchanged. A catalog snapshot's plugin keys are now `@lf/web/fetch_url` for a package's plugin, each spec carrying its `name`; a snapshot with plain names still reads.
- **`@lf/web` has a `render` plugin: text or HTML drawn as a PDF by the host's browser.** `web.render(text, { pageSize, margin })` has the call shape of `pdf.render`. HTML (a document, or markup such as an email body) keeps its layout; plain text is put on a page with its line breaks kept. It prints through the host's browser slot (the page's print to PDF), so any text the browser's fonts cover prints, with no `?` substitution and nothing added to the core image. With the slot empty (`lf`, the slim API image) the call is refused by name, as a gated document is; there is no fallback to `pdf.render`'s writer. Scripts in the HTML do not run.

### au-delete

- The legacy v3 output pipeline is removed (its executor, per-destination adapters, authoring agent and the `knowledge.outputAgent` / `knowledge.expressionWriter` tRPC routes). It had no remaining callers; movements are the only way data moves. A migration sets any stored v3 output (`pipeline_output.config_version = 3`) still marked live or dry-run to `off`; its config is kept.
- The frozen translation-graph evaluator and its parity-era schema tests are removed from the platform and the engine package. Movement results are unchanged.

### au-units

- **`system` is a module, `@lf/system`** (`modules/system`), hosted in process by the platform. Platform-supplied: it reads the platform's own records of runs and events, so it is never published or shipped with lf. Movements, events, fields and timing are unchanged (recorded parity: the whole read surface and the poll replay identically). Switching back is one line (`BUILTIN_MODULES`).
- A module's poll now receives the automation its listen belongs to (`movementId`, optional, protocol 2 minor), so a source about automations can keep an automation from being told about itself.
- **Listen-Fire Valuations is a module, `@lf/native-valuations`** (`modules/native-valuations`), hosted in process by the platform. Platform-supplied: it calls the platform's own Valuations API, so it is never published or shipped with lf. The movement tag (`native-valuations`), credential type, events, fields, writes, commands and the hosted webhook URL are unchanged (recorded parity against a fake Valuations API: the whole surface, the computed `Valuations` edge, writes, commands, inbound and the webhook lifecycle replay identically). A credential that names no base URL still means the platform's own address (`API_BASE_URL`). The credential is now read on every call, so a rotated api-key is seen at once. Switching back is one line (`BUILTIN_MODULES`). The Valuations product itself (its REST routes, schema and the outbox worker that sends the webhooks) stays in the platform.
- Valuations deliveries are now verified by the module's declared inbound (the same `attio`-style HMAC over the same headers). Existing subscriptions keep today's leniency; a subscription created from now on with no usable secret refuses deliveries (every registration mints one).
- `defineModule` accepts a manifest naming the package's bare name as spelled (`native-valuations` for `@lf/native-valuations`) as well as its slug.
- **WhatsApp is a module, `@lf/whatsapp`** (`modules/whatsapp`), hosted in process by the platform. The adapter, the Meta inbound parse and the Meta Cloud API client its sends use moved; the platform hands it its one Meta app (the same `WHATSAPP_*` and `TWILIO_ACCOUNT_SID` env) as the module's credential, and its files. Unchanged: webhook URLs, their verification and verify-token handshake, phone verification (OTP), which phone belongs to which team, the adapter type, trigger kinds, events, fields and every send (recorded parity: the whole surface replays identically on the old line and on the module). Published: lf can serve it with your own Meta access token and phone number id. Switching back is one line (`BUILTIN_MODULES`).
- **`email` is a module, `@lf/email`** (`modules/email`), hosted in process by the platform and published. It holds the adapter, both providers' inbound parse and signature checks (Mailgun's HMAC, Resend's Svix), the Resend message and attachment fetch, and the outbound senders (Resend, Mailgun, the dev loop's outbox). The platform's own mail (magic links, signup confirmation, notices) sends through the module's sender, built from the same environment as before. Unchanged: inbound addresses, the adapter type and its `mailgun`/`resend` aliases, trigger kinds, routing keys, every accept/refuse answer at the doors, and every env var. Routing mail to a team, the dropped-mail and outbound-email ledgers and the doors' routes stay with the platform. Recorded parity: the adapter, the doors and the senders replay identically on the legacy line, the module in process and (adapter) the module served as a process. Switching back is one line (`BUILTIN_MODULES`).
- Hosts other than the platform can run `@lf/email` with a user's own Resend or Mailgun account as its `email` credential (`resendApiKey`, `mailgunApiKey`, `mailgunSendingDomain`, `from`, …); `emailSenderFrom` makes a sender of that credential. The engine no longer exports the mail doors (`movement-engine/public/inbound`); import them from `@listen-fire/email`.

### au-light

- **A light `lf`.** `cargo install listen-fire` is unchanged (the default features are the full `lf`). `cargo install listen-fire --no-default-features --features cli` builds a light one for embedding or a small box: SQLite store, local and `serve-module` modules, `lf check`, `lf run`. It leaves out the Anthropic client (`anthropic`), the OAuth2 sign-in and token refresh (`oauth`), the Postgres store and its TLS (`postgres`), the inbound doors and `lf serve` (`serve`), and with them the whole TLS stack. Each omitted piece refuses by name when a project asks for it ("this lf was built without the `postgres` feature…").
- **`@listen-fire/model-providers` is chat only.** Embeddings, image generation and transcription are now `@listen-fire/embedding-providers`, `@listen-fire/image-providers` and `@listen-fire/transcription-providers` (import `embed` from `@listen-fire/embedding-providers`, and so on). The vendor SDKs stay optional peers.
- **S3 storage and Google OCR are optional packages**: `@listen-fire/files-s3` and `@listen-fire/ocr-google`, `optionalDependencies` of the api, so `pnpm install --no-optional` leaves out the AWS and Google Cloud SDKs. A default install and the same environment behave as before; a build without a package whose variables are set refuses at first use, naming it.
- An embedding host with no file-text module now fails an `extract` over a file naming the file ("this host has no file-text module, so it cannot read the file "deck.pdf"").
- The api no longer depends on `@langchain/*` or `@slack/events-api` (nothing imported them), and the unused `lib/ocr` copy of the OCR code is gone.

### s-logs

- Set `LOG_FORMAT=json` to log one JSON object per line with a Cloud Logging `severity` (`DEBUG`/`INFO`/`WARNING`/`ERROR`/`CRITICAL`), `message`, `timestamp` and `contextId`. The default is unchanged. Boot refuses any other value.
- New optional database pool settings for small Cloud SQL instances: `PRISMA_POOL_MAX`, `KYSELY_POOL_MAX` and `KYSELY_POOL_IDLE_TIMEOUT_MS`. Unset keeps today's pool sizes. Boot refuses a value that is not a whole number in range. See `deploy/SELF_HOSTING.md`.

### s-redis

- Redis is now truly optional. With `MESSAGE_QUEUE_REDIS_HOSTNAME` unset (or, on compose, set empty in `deploy/.env`, which also keeps the bundled Redis from starting), the favicon cache, MCP OAuth in-flight state and the runaway-loop guard's counters live in one small expiring Postgres table (`automations.cache_entry`, added by a migration) instead of nothing or process memory. They are now exact across API instances and survive a stop between requests; the loop guard pays one database round trip per dispatch. With the hostname set, Redis is used exactly as before. Defaults are unchanged: compose still runs the bundled Redis unless you ask otherwise.

### s-enqueue

- **No movement runs inside a request.** Run now (the app, `POST /automations/run`, the trigger Send box), event replay (the app and admin), inbound email, WhatsApp, and a fired callback button or link now store the event, queue a work row and answer; whichever worker drains next runs the movement, as Slack and the webhook doors already did. A deployment whose api stops between requests no longer loses or stalls those runs; one with an always-on worker sees the same runs, a moment later.
- **Run now and replay answer with the run's id at once** and the caller follows it: the app polls the new `movement.runStatus` (admin: `crossTeamOps.replayRunStatus`) until the run settles. A run waits in the queue as `running`; a paused listener or a guard settles it `failed`, naming why.
- **Retrying a request no longer starts a second run.** Run now takes an optional `requestId` (the app sends one per press); a retry with the same id gets the first run back. WhatsApp messages are now deduplicated on their message id, as email already was on its Message-Id.
- **A loop-guard throttle's held event is released from the work queue**, not an in-process timer, so a restart no longer drops the release.
- **A fired callback answers 202** (recorded, the body queued) on the HTTP callback door, where it used to answer 200 after starting the body in the request's process.

### s-image

- The API image is now built in two variants and carries production dependencies only. `ghcr.io/listen-fire/api` is unchanged in features (it keeps Chromium); new `ghcr.io/listen-fire/api-slim` leaves Chromium out for a smaller image and faster cold start. Document fetches behind browser-rendered viewers (DocSend, Papermark, Notion) and PDF rendering fail on the slim image with an error naming the browser variant. Compose runs the browser variant unless `LISTEN_FIRE_API_IMAGE` and `LISTEN_FIRE_API_TARGET` are set (see `deploy/SELF_HOSTING.md`, "Image variants"). The demo's seed and fake CRM services now run the compiled scripts, not ts-node.

### n-browser

- **The browser is a slot the host fills.** A module asks for a page through `ctx.browser`; the platform's api image fills it with Chromium (`@lf/chromium`), and lf, `serve-module` and the api-slim image leave it empty, so a module asking for a page is refused naming the slot. Limits are the slot's: 2 sessions at once, 5 minutes each. Wire and contract suite: [browser-slot.md](docs/contracts/browser-slot.md).
- **The gated-document reader moved into `@lf/web`.** DocSend, Pitch, Canva, Google Slides and Docs, Papermark, BriefLink, Tome, Figma and Notion are read by the module through the browser slot, not by the platform. On the platform nothing changes: same pages, same PDFs, same alerts. Off the platform a gated address fails naming the empty browser slot (it said "the platform's gated-document browser" before); a host that lends a browser gets the document read and kept in its files. A shared Google Drive file is read with the credential's new optional `googleDriveApiKey` off the platform (the platform keeps `GOOGLE_DRIVE_API_KEY`).
- **lf:** `core: { browser: … }` is refused: lf has no browser module.

### au-ask

- **`ask` is a module: `@lf/ask` (`modules/ask`).** Nothing changes for a movement: `asks = ask()`, the eight families, `Url`, `State`, `Cancelled`, and reading, writing or awaiting `Response` behave exactly as before, under the same `ask` type. The module owns what an ask is (the families, the answer each accepts, open → answered or expired, the first answer standing); the host keeps the records in its kv, answers at its own door, and wakes a run parked on an ask when the ask settles.
- **On the platform nothing moves.** The asks table is the module's kv, so asks raised before this release (open, parked on, or settled) answer, cancel and wake exactly as before. The answer link stays `/api/asks/<token>`; the link page, Slack and Telegram buttons, MCP, the control tower and `POST /v1/asks` all answer through the module. Whoever waits on an ask is now told from one place, the table's settle; an ask closed because its run went away also queues a wake, which finds nothing parked and does nothing.
- **A host with no answer door refuses to raise an ask, by name**, rather than minting a link nobody can open. lf does not host `@lf/ask` yet.

### au-engine

- **The engine package no longer carries a model vendor, Google auth or a logging library.** `@listen-fire/engine`'s runtime dependencies are now engine-contracts, movement-lang, shared, zod and safe-stable-stringify. Nothing an operator sets changes, and saved movements run as before.
- **New `@listen-fire/anthropic` (`@lf/anthropic`, the models slot's module for Claude).** The Anthropic client, its web tools and structured output, the chat seam, the keyed provider, the extraction and `AI()` clients, the JSON reply reader (`parseJson`, `parseJsonReply`) and the price table (`prices.json`) moved here from the engine. Embedders: import them from `@listen-fire/anthropic`; the engine's `public/anthropic` and `public/json` entries are gone, and `public/models` no longer carries the clients or prices. The Rust `lf` embeds the same `prices.json` (its own copy is gone), and both clients are tested against the module's shared fixtures.
- **New `@listen-fire/judge-llm` (`@lf/judge-llm`, the judge slot's module).** The LLM identity judge (its rules, prompts and recorded replay) moved here; the engine keeps the slot. The platform fills it as before.
- **Google service-account auth left the engine.** Vertex and Gemini get it from `@listen-fire/model-providers` (`google-auth-library` is now its optional peer); the platform's Gmail adapter owns domain-wide delegation and the mailbox allowlist; Gmail scopes come from `@listen-fire/gmail`. The engine's `public/google-cloud` entry is gone.
- **Engine logging is a hook.** The engine logs through one replaceable hook (`routeEngineLogsTo` in `public/log`) that prints the same text or `LOG_FORMAT=json` lines to stdout by default. The api server keeps winston for request lines and uncaught exceptions, in the same line format.
- **`tsx` is now an optional peer of `@listen-fire/module-kit`.** `serve-module` serving a built module needs none; install `tsx` beside it to serve a module written in TypeScript.

### n-pdf

- **A PDF is the `@lf/pdf` plugin's, not Chromium's.** ``import { `@lf/pdf` as pdf } from plugins``, then `pdf.render(text)` is a file (A4 by default, Helvetica, the text wrapped at the page edge, spaces and line breaks kept). Settings, last: `{ pageSize: "a4" | "letter", margin }` (points). No browser, no dependency, no font to ship, so the core image stays small. A character outside Latin-1 and the Windows-1252 punctuation (CJK, emoji) prints as `?`, and the run is warned, naming `@lf/pdf` and that a Unicode PDF module can replace it. The platform loads the module in process; `lf` serves it with `serve-module` like `@lf/web`.
- **Language versions 1 to 4 keep `FILE(text, "pdf")`**, drawn by the same writer. From version 5 `FILE(…, "pdf")` and `File.from(…, "pdf")` are `MOV_V5_SPELLING`, with `pdf.render(text)` as the rewrite (not marked safe, because the import is yours to add), and `pdf` used without its import offers the import line as a fix. `File.from(…, "text")` is unchanged. Added to the platform's plugin catalog as the second package after `@lf/web`.
- **Plugin answers can carry files and warnings** (adapter protocol 2, additive): `files` (bytes inline as base64, stored by the host and put at `data.<field>`) and `warnings` (each a warning on the run, `MOVENG_PLUGIN_WARNING`). A plugin declaring a `value` output of type `file` answers it as `files.value`.
- In `lf`, a `"pdf"` kind that only meets the host at run time (`File.from(t, kind)`) fails naming the plugin, and `lf`'s own writer is gone.

### n-kg

- **The knowledge graph is a module, `@lf/kg`, that the platform supplies.** Movements import and use it exactly as before (`` `@lf/kg` ``, `connect kg`, the same record types, edges, `Record Change` event and listen settings); versions 1 to 4 keep their behaviour. The module reaches the graph only through a store the platform hands it, so nothing about the graph is built into the engine any more.
- **A graph change now runs its listening movements as queued work, never inside the API process's graph loop.** With `KNOWLEDGE_MUTATION_DELIVERY=local` (the default), the automations drain takes each change off the graph's outbox and queues one receipt and one run per matching listen, as for any adapter's webhook; the server's drain loop or a scheduled `drain:once` runs them. Each change is stored as a trigger event (visible and replayable like a webhook's), and the run-mode, loop-guard and `suppress_self` gates apply as they do to every other source. No setting changes. In a process that mounts `knowledge` without `automations`, `local` events now wait undelivered instead of failing on a backoff (`up.sh` already sets `webhook` there).
- With `KNOWLEDGE_MUTATION_DELIVERY=webhook`, a graph listen's `type:` and `fields:` now narrow which changes fire it (before, that path did not check them, so any change could start any graph listen), and its signed deliveries are held to the platform's rule for signed inbound (subscriptions that existed before keep their old leniency).

## [0.12.0-rc.2] - 2026-10-19 (pre-release)

This is a pre-release for trying out, not the full 0.11.0 line's replacement: container images are
published at this tag only (never `latest`), npm packages under the `next` tag, the GitHub releases
are marked pre-release, and the docs are under `/docs/next/`. The big change is language version 5; the
rest of this section is its detail.

**Language version 5, Dancing Wren, is a PREVIEW.** Existing automations keep their version 1 to 4
pins and run unchanged. Version 5 is opt-in: an automation moves to it only through the explicit
upgrade (`lf upgrade`, or `upgradeAutomation` through the API), never by an ordinary edit or the
release itself. Expect the version 5 rules and their diagnostics to still shift before the full
release.

Language version 5, **Dancing Wren**, arrives. New automations are written in it. Every change in
it is a refusal, so an automation that uses a retired form has an error under 5, stays on its
version, shows Review and behaves exactly as before; rewrite the form and upgrade (`lf upgrade`,
or `upgradeAutomation` through the API). Versions 1 to 4 keep their behaviour (proved by a version
4 conformance corpus). Every rule, with rewrites, is in the [Dancing Wren migration
guide](docs/language/dancing-wren-migration.md).

**An upgrade rewrites the old spellings, when asked.** `upgradeAutomation` (and the agent tool)
first rewrites an automation by the fixes the checker offers under 5 that are marked safe (they
provably keep the meaning), and lists the others with their rewrite (`applyAllFixes` applies them
too); only the rewritten text is judged, and when it is clean the text and the pin move in one
save. An automation left with errors keeps its text and its pin, and what is left is listed
against the rewritten text. The deploy check never rewrites an automation's text: it moves a pin
only when the text as written is already clean under the newer version, and otherwise tells the
team an upgrade can rewrite it. For a local project, `lf upgrade` rewrites the movement files in place
(`lf upgrade --check` prints the diff); `pnpm --filter movement-lang language:upgrade` does the same
for any file or a program on stdin. `AT(x, "k")` is rewritten to `x["k"]`, which keeps a record's
refusal (`x.k` would read the field). A narrowing a host registers matches a hop's WHERE however
the field read is spelled (`e.action` under 5, `action` before). Comments and layout outside the rewritten spans are kept byte
for byte; on text already in the version 5 spelling it changes nothing.

**Every built-in integration is now a module, and the six bundled plugins are one.** Granola,
Evertrace, Dropbox, Google Sheets, Google Drive, Gmail, Affinity, Airtable, Attio, Telegram and
Slack run from `modules/<name>`, and the bundled plugins from `@lf/web`; the platform loads each in
process and `serve-module` serves the same code everywhere else. For a team nothing changes: each
was held to a recording of its old adapter (same requests, answers and writes), webhook URLs,
signatures and stored credentials are untouched, and each can be switched back with one line.
**Action may be needed:** Affinity, Airtable, Attio and Slack webhooks whose subscription has no
signing secret (missing, blank or a placeholder) are now refused; Affinity needs the account's
Webhook Signature Key, then the listen registered again. The API logs at boot how many live
subscriptions this refuses. A separately run module's server secret now belongs to its install
and the provider credential to the connection (`connect … using …`), on the platform, in `lf` and
in `lf-host`; one new nullable column, `external_service_credentials.declared_credential`. A
module served as a process hands out its files' bytes at one-use URLs under `MODULE_PUBLIC_URL`
(else the address it binds), never under the address a caller claims. Off the platform, `@lf/web`
refuses a LinkedIn profile or gated document address by name. The sections below, one per stream
(`ev4-*`), have the detail.
### r-fileown
- **Files uploaded before the upgrade are readable again by the team that used them.** A migration gives each older upload (stored as `<uuid>/<name>`, such as a Run-now upload a parked run still holds) the document row the file check reads, for the one team whose events, runs, parks, callbacks, asks or documents reference it. A file two teams reference gets no owner (the deploy log counts them); a file nothing references stays unreadable. The check itself is unchanged.

### r-rehearsal-fixes

- **The `migrate` log no longer shows the database password** (the runner reads `DATABASE_URL` from the environment; the AWS and Fly guides stop passing it as an argument). **The MinIO warning ends once the copy is done:** a successful `copy-from-minio` records `minio_copy_done` in the config volume. **`up.sh --demo`** now starts the fake CRM the seed needs. **`POST /automations/run`** accepts an automation name.
### r-guardslot

- **The loop guard is a core slot, off by default.** What `r-loopguard` built into the run host is now the `loopGuard` slot, filled by `@lf/fingerprint-guard` when `lf.yaml` says `core: { loopGuard: "@lf/fingerprint-guard" }`. With no guard, neither lf nor the platform suppresses anything and a movement's own write echoing back runs it again (the platform's `suppress_self` flag is unchanged). The guard's memory moved out of the store: its own file `.lf/guard.db`, or a shared Postgres database (`url`, schema `lf_guard`); the store wire's `writes.*` methods and Postgres migration 3 are gone. Wire and contract suite: [loop-guard-slot.md](docs/contracts/loop-guard-slot.md). `examples/lf-attio` opts in.
- **Who issues a webhook's signing secret** is declared: a module's `inbound` may say `secretIssuedBy: provider` (adapter protocol 2, additive; absent means `installer`). `lf connect` then asks for no webhook secret, and `lf serve` (and the platform's listen reconciliation, for a built-in) withdraws a registration that returns none while none is held. `@lf/attio` and `@lf/airtable` declare it.
### r-grandfather

- **Existing webhook subscriptions keep the old leniency.** Every subscription row present when this release's migration runs is marked `grandfathered_unsigned`; while it holds no usable secret, Attio and Airtable verify as before (against an empty key) and Affinity accepts any delivery. Setting the secret makes it strict. New subscriptions are always strict. The boot log counts grandfathered unsigned subscriptions per module.
### r-attio-walk

- **`lf serve` registers a source's webhook itself.** On start, each module that registers webhooks (`ensureEventSubscription`, e.g. `@lf/attio`) gets one for the events its live listens name, at `<publicUrl>/api/public/webhook-sync/<provider>/<credential>`; the id, events, URL and the secret the source issues are kept on that credential, so a restart changes nothing and a removed listen removes the webhook. `lf connect <module> --base-url / --oauth-authorize-url / --oauth-token-url` point a module and its sign-in at a fake or proxy. `@lf/<name>` resolves in the workspace lf was built in. Attio's `record.created` and `record.deleted` carry an idempotency key, so a redelivery runs nothing. Walkthrough: [examples/lf-attio](examples/lf-attio/README.md).
### r-json

- `lf` gains `--json` on `check`, `catalog`, `run`, `resume`, `call`, `cancel`, `runs`, `connect` and `credential list`: one stable JSON document per command, so agents need not parse the human text (docs/lf-json.md). New `lf runs show <run-id>`: one run's status, event, trace, writes, cost and what it is parked on.
### r-doclinks

- Every hover link the language server emits points at a real built docs page and heading, under one base constant (`https://listen-fire.github.io/listen-fire`); a test builds the site and checks each. `lf-json` joins the site; `Text.includes` and `List.includes` get handbook entries.

### r-lsp

**`lf lsp`, a language server for movement files.** Diagnostics (the Rust checker, against the project's catalog, 200 ms after an edit), completion (what is in scope, fields after `.` and through a hop's alias, the edges a walk can take next, built-ins as version 5 spells them, module tags in imports, a listen's settings keys, credential names after `using`), hover with a link to the versioned docs, go to definition, and the checker's fixes as quick fixes. The service is the new crate `listen-fire-language`, written from scratch over the checker's own results ([docs/contracts/language-service.md](docs/contracts/language-service.md)).

### r-limits

- Drain pools: `lf drain --kinds poll_listen` (or `resume_timer,wake_await,fire_event,fire_callback`, and `cron` for the cron ticks) claims only work of those kinds, so polls and run steps can be drained by separately sized fleets. Both stores and the store wire (`work.claimDue`'s `kinds`) take the filter; the run host contract holds every store to it.
- Provider limits: a module (and a models provider) may declare `limits` in its manifest (`{ scope: credential | module | install | team, calls, per, concurrent }`) and answer `retryAfter`. A new core slot, `limiter`, keeps them: lf and the platform ask it before every module call and model request and wait in process while it refuses. The default, `@lf/memory-limiter`, counts in one process (the 8-requests-in-flight model cap is now `@lf/anthropic`'s declared limit); a limiter shared by many hosts is a module filling the slot over [its wire](docs/contracts/limiter-slot.md). The engine knows nothing of limits.

### r-async

- Embedding the engine in Rust: the typed host interface is always asynchronous, in one shape. Every host trait method returns a future (`HostFuture`; an in-memory host returns `embed::ready(…)`), and `embed::run`, `resume` and `fire` are async. A run starts every request the engine has pending at once and answers each as it lands, in any order, as `lf` does over the JSON route: two 100 ms calls in the arms of an `all(...)` take 100 ms, not 200. Plain futures, no runtime dependency. **Breaking** for an embedder of 0.11.0's synchronous traits (not yet published).
### r-every

- A polled listen's own poll interval is spelled `every: 5m` from language version 5 (`listen to feed { every: 5m } fire seen`); versions 1 to 4 keep `pollIntervalSeconds: 300`, and under 5 that key is `MOV_V5_SPELLING` with the `every` fix. The platform's poll worker and lf both read it; every polled lf module accepts it.

### r-docsite

- A static documentation site built from the repo's handbook, guides and contracts: `pnpm docs:build` writes `site/docs/v5/<page>.html` (anchors stable, URL scheme in `docs/README.md`) and checks its links; the `docs` workflow publishes to GitHub Pages on a `docs-v*` tag or manual run only.

### r-poll

- lf polls a module that declares `poll: { intervalSeconds }`: `lf serve` on the interval, `lf drain` when due (a poll missed while no worker ran is one poll; one worker at a time per listen, under the work queue's lease), `lf run --poll <movement>` at once. The module's checkpoint is kept per listen in either store (no migration); each event runs the listen as a webhook's does. A listen with no webhook source (Granola, Evertrace, Dealroom, Gmail's poll) now fires in lf.
- lf's result check keeps an event's `idempotencyKey` (it dropped it), so a redelivered webhook or poll event runs a listen once.

### r-units

- `cron` and `manual` are run-host units (from language version 5): in every file's scope, already connected, with no import — `listen to manual fire hello`, `listen to cron { schedule: "0 9 * * 1" } fire digest`, the parameter typed `<manual-[:Invocation]->>` / `<cron-[:Tick]->>`. A file's own import or binding of the name replaces the unit; `connect manual` is told to listen by name. Versions 1–4 unchanged. Both checkers, the Rust engine, the platform's listen derivation (trigger rows, Run now) and lf.
- lf: the units are built in (catalog, `lf check`); `lf run <movement>` fires a manual invocation; `lf serve` and `lf drain` fire each cron listen's due tick, a tick missed while no worker ran once on the next drain (the occurrence's receipt keeps it to once across workers). `lf init`'s starter is `listen to manual fire hello`, so init → check → run needs nothing installed.

### r-crates

- The Rust crates are ready to publish (not published): `listen-fire-parser`, `listen-fire-checker`, `listen-fire-engine`, and the facade `listen-fire`, which re-exports them and installs `lf` (`cargo install listen-fire`; crates/lf is that crate, its CLI dependencies behind the default `cli` feature). All four at 0.11.0; `cargo publish --dry-run` of the four together is green. `cargo build -p lf` is now `-p listen-fire`.
- Embedding the engine in Rust: `listen_fire::engine::embed` checks a movement and runs/resumes it on an event, its host families as traits (store, models, judge, files, adapters, modules, secrets, clock and ids, trace) over the same requests the WASM boundary carries. [`examples/rust-embed`](examples/rust-embed) is a toy game loop running a movement when a monster is slain. `embed::resume` takes why the flow is woken (`Wake::Timer` or `Wake::Arrival`: an awaited adapter record or callback call re-enters the await), `embed::fire` runs a called callback's body, and a model, judge, plugin or file read can refuse on the run's budget (`HostFailure::budget`). Real movements (an `ai` call, an extraction, the identity judge, files, a plugin, awaits, callbacks, a join) are run through this typed route and the JSON route in `crates/movement-engine/src/embed/end_to_end.rs`.

### r-embed

- Embedding: a product can let its customers write and run movements in its own process ([docs/embedding.md](docs/embedding.md), [`examples/embed-saas`](examples/embed-saas)). New entry `@listen-fire/engine/public/embed` (the in-process host, adapter introspection, the listen routing table, priced model clients); `RunInput.limits` carries the segment limits from a TypeScript host, and `movement.wasm` is rebuilt so they hold.
- The packages are ready to publish (not published): `@listen-fire/engine` (was `movement-engine`), `@listen-fire/engine-contracts`, `@listen-fire/module-kit`, `@listen-fire/movement-lang`, `@listen-fire/shared`, `@listen-fire/file-text`, `@listen-fire/model-providers` and every `@lf/<module>`, each 0.11.0, built to `dist/` with declarations by `scripts/build-packages.cjs` on `pnpm pack`. Sources still import the old spellings through workspace aliases; `pnpm --filter` takes the new names.
- Merged onto r-boundary: the published `@listen-fire/engine` serves only `public/*` (its `publishConfig.exports`); in the workspace the internals still resolve only under the `movement-engine-internals` condition. The engine's own tests reach internals by relative path, not the old package name.

### tidy-arith

- **From language version 5, arithmetic on a value that may be absent is refused** (`MOV_ABSENT_REQUIRED`): `+ - * / %`, unary `-`, a built-in's number parameter, and `List.sum`/`avg`/`min`/`max` over a list that may hold an absent member. Why: the engine reads an absent value as 0 there, silently. Guard it, `coalesce` it, or `List.compact` the list; the diagnostic writes the guard and the fallback from the operand. Versions 1 to 4 run as before; a move up across 5 is an upgrade warning ([migration guide §18](docs/language/dancing-wren-migration.md#18-arithmetic-needs-a-number-that-is-there)).

### tidy-filternarrow

- **From language version 5, `filter(xs, (x) => x != null)` answers a list of present members**, as TypeScript's inferred type predicate types `xs.filter(x => x != null)`. The narrowing is the function's own test: every `return` that may keep a member must prove it present (`!= null`, `!(x == null)`, a conjunction, a guard clause that returns `false`). So the filtered list clears `MOV_ABSENT_REQUIRED` on `List.sum`/`avg`/`min`/`max`, whose fix now offers this form too. Versions 1 to 4 unchanged ([migration guide §18](docs/language/dancing-wren-migration.md#18-arithmetic-needs-a-number-that-is-there)).

### tidy-rust2

- A third-party store module fills lf's store slot: an externals folder whose `lf-external.yaml` says `kind: core`, `slot: store` and its `command`, named by lf.yaml's `core: { store: <name> }`. lf starts it and speaks the store slot's wire to it, JSON-RPC on its stdin and stdout ([docs/contracts/store-slot.md](docs/contracts/store-slot.md), within adapter protocol 2): the methods `lf --contract-store` serves, plus `store.open` with the module's settings. `lf connect <name>` asks its declared settings and opens it once. `lf --contract-store-slot` serves the project's store slot, so the run host's contract suite runs through a module. The models, judge and files slots still take only a built-in.
- An event with an `idempotencyKey` runs each listen once: a redelivery runs nothing and `lf run` says so. A dry run notes no receipt. The receipts are the SQLite state file's new `event_receipt` table and @lf/postgres-store's migration 2 (`lf.event_receipt`); **a Postgres store needs `lf connect @lf/postgres-store` once** to apply it (lf refuses a schema at version 1 until then).
- The host's models door is served outside `lf serve` too: under `lf run`, `resume` and `drain` a process module's `ctx.models` reaches the models slot (LF_HOST_URL is a loopback listener with the models door alone; a push to it answers 404).

### tidy-rust

- `lf` is built from the Cargo package `lf` (`crates/lf`; was `lf-host`): `cargo build --release -p lf`. `lf --version` prints the crate's version, now 0.11.0 with the packages; the release workflow refuses an `lf-v<version>` tag that names another.
- At most eight model requests are in flight from one `lf` process, as the TypeScript client allowed. `EXTRACTION_OUTPUT_BUDGET=1` (or `true`) switches on the extraction loop guard in `lf` as on the platform: a ceiling sized from the call's input (8,000 to 32,000 tokens) and one continuation.
- A model reply's broken JSON is repaired by a port of the npm `jsonrepair` 3.8.0, held to the TypeScript engine's reading over a corpus of 114 malformed replies. The crate it replaces read 32 of them differently: a truncated list lost its last entry, and a truncated reply with escaped quotes turned into made-up keys.
- Past a segment's wall clock, what is in flight gets five seconds to finish; then a read or a model call is dropped, and a write to an external system is waited for to its end, never cut off half-sent.
- A limit a segment meets (`MOVENG_LIMIT_*`) is never swallowed: a read the engine makes to push a filter down and an await's re-check after parking pass it on, and a `map` or `all` reports it over an earlier member's failure that `onError` could forgive.
- An adapter call's answered `cost` (adapter protocol 2) rides the answer into the engine's ledger (`adapters.call` answers take an optional `cost`), so the cost cap counts it before the segment's next priced call rather than from the next segment.
- @lf/sqlite-store's `path` setting is refused unless it names a file in a folder that exists. `lf connect @lf/judge` and `lf connect @lf/local-files` write no empty entry to the secrets file.

### r-retire

- The Rust binary is now `lf` (Cargo package and bin `lf`, in `crates/lf`; usage text, release workflow, container image and docs follow). The TypeScript `lf` is gone: `apps/cli` is only the test harness that drives the built binary (`LF_BIN`, default `target/debug/lf`). Tests that compared the two were dropped.

### r-boundary

- The platform reaches the engine only through its public entries (`movement-engine/public/*`): 603 internal imports in apps/api (plus apps/cli and model-providers) now name a public entry, the guard's baseline is empty, ESLint refuses an internal import, and the package's `exports` map refuses one at run time. Engine tests still in apps/api reach internals under the test runners' `movement-engine-internals` condition.
- 39 engine-only test suites moved from apps/api into packages/movement-engine (`pnpm test` there); the rest still need the platform and stay.
### r-deploy

- A container image for the Rust `lf` (`deploy/lf/`): `lf serve` for the webhook and callback doors and `lf drain --until-idle --max-seconds N` for workers, on the Postgres store (`LF_STORE_URL`, TLS). A compose file for a local trial and a page on scale-from-zero platforms. `serve` listens on the address `LF_BIND` names (default loopback).
### r-slots

- Core services are modules filling slots. lf.yaml's `core:` names the module per slot (`models` @lf/anthropic, `judge` @lf/judge, `store` @lf/sqlite-store or @lf/postgres-store, `files` @lf/local-files; each slot defaults to the first). `lf connect <core module>` asks its settings and runs its setup: @lf/postgres-store creates and migrates its own `lf` schema and no longer touches the hosted product's tables, and now keeps pull cursors. lf.yaml's `store:` is refused with the way over (`core: { store: … }`); `--store` still names a store outright. The deploy image reads the store's settings from `LF_SECRET__POSTGRES_STORE__*` and runs the setup as a one-shot service.
- Adapter protocol 2, additive: a manifest may declare `kind`/`slot`, `settings` and `hostModels`; requests carry `credentials` (every declared one) and `settings`; answers may carry `cost` (charged to the run's spend, counted by the cost cap); the `credential_refused` code makes the host refresh and retry once; the host's models door (`POST …/adapter/<type>/models`); events carry `idempotencyKey`.
### r-dist

`lf` ships as a download. Tagging `lf-v<version>` builds `lf` for macOS (arm64, x64) and Linux (x64, arm64, static) and attaches the archives and `SHA256SUMS` to a GitHub release (`.github/workflows/lf-release.yml`); `scripts/dist/install.sh` verifies the checksum and installs to `~/.local` (or `--system` for `/usr/local`). `lf init [dir]` scaffolds a starter project (`lf.yaml`, one movement that checks clean, `.gitignore` for `.lf/` and secrets). Built-in modules ride in each archive (`share/lf/modules`, found beside the binary or at `LF_MODULES_DIR`); an external names one as `module: "@lf/dealroom"`. Modules are TypeScript, so running one needs node.
### r-safety

- A segment now has host-set limits with safe defaults: a step budget, one text's size, one list's or map's size, and the result's size; past one the segment ends coded `MOVENG_LIMIT_*`, never forgiven by `onError`. lf reads them from `MOVEMENT_MAX_STEPS`, `MOVEMENT_MAX_TEXT_BYTES`, `MOVEMENT_MAX_COLLECTION_ITEMS`, `MOVEMENT_MAX_RESULT_BYTES`, and keeps a per-segment wall clock (`MOVEMENT_MAX_SEGMENT_SECONDS`, default 900). The table and the network review: [docs/contracts/run-limits.md](docs/contracts/run-limits.md).
- The engine itself refuses a model call once the run has spent its cost cap, so the cap holds on any host.

### lfr-upgrade

- `lf upgrade [--check] [--all]` rewrites a project's movement files by the Rust checker's own fixes, with the TypeScript `lf upgrade`'s output, exit code and resulting file text.

### r-docs

- [Getting started with `lf`](docs/getting-started-lf.md): init, write, connect a module, add a credential, run, serve. The handbook chapters and `examples/lf-acme` already read in the version 5 surface and check clean.

### Language version 5, Dancing Wren: what breaks

- **A field read off text is refused** (`MOV_TEXT_HAS_NO_FIELDS`, from version 5). `t.Name` where
  `t` holds text reads nothing: both engines answer null. Why: a text has no fields, and a read
  that always answers null is a mistake the checker said nothing about. Under 3 and 4 it is a
  warning, and the program runs as before.
- **The everyday spelling outside walk brackets** (`MOV_V5_SPELLING`, with the exact rewrite as
  the diagnostic's fix). Why: code that runs step by step reads like TypeScript, so a model or a
  person writes it right first time, and a walk's brackets read like a query because the source
  system may run them. Core words are lower case (`map filter reduce count first only exists
  coalesce sort members ai fail`); the other built-ins live in namespaces (`UPPER(t)` is
  `Text.upper(t)`, `DATE.TODAY(z)` is `Date.today(z)`, `SUM(xs)` is `List.sum(xs)`); `&& || !
  c ? a : b true false null` replace `AND OR NOT IF … END TRUE FALSE NULL`; `ISNULL(x)` is
  `x == null`, `EXISTS(value)` is `value != null`, `AT(xs, i)` is `xs[i]`; settings go last
  (`map(xs, f, { concurrency: 2 })`, `ai(p, { tier: "careful" })`, `await until(c, { every: 1h
  })`); `ERROR` is `fail`; `movement` is `function`; an `if` condition is parenthesised; an
  adapter is set up with `crm = connect attio using acme { dryRun: true }` and imported by its
  package tag (`` import { `@lf/attio` as attio } from adapters ``). Inside walk brackets the
  words stay CAPS (`WHERE … AND … CONTAINS`), and a field is read through the hop's alias
  (`-[c:Companies WHERE c.Name == n]->`); a bare name there is only ever a variable, so
  `c.Name == Name` compares the field with a variable of the same name. Messages name built-ins in the program's own version's
  spelling. Upgrade with `lf upgrade` or the API's upgrade, which apply every fix, check the
  result under 5, and move the pin only when it is clean. The handbook, the examples and the
  [migration guide](docs/language/dancing-wren-migration.md#2-the-everyday-spelling) show only
  the new spelling.
- **`write … bind` is retired** (`MOV_WRITE_BIND_RETIRED`). Why: the engine kept the
  correspondence in a store no system holds. Store the link in the system that holds it: a field
  the next write finds the record by (`unique by`), or an edge there.
- **`#` hops are retired** (`MOV_META_HOP_RETIRED`): `-[:#name]->`, `-[f:#resources]->`, on a walk,
  a head, a write or match target, or a type's address. Why: there are no meta edges, only the edges
  a system declares. A plugin is a function: `-[:#transform { plugin: … }]->` (refused since 3)
  now shows the call form, `import { p } from plugins` then `out = p(…)`.
- **`delete` only where the system declares it.** `MOV_DELETE_NOT_DECLARED` when the record's type
  does not say `deletable: true` in its describe; `MOV_DELETE_NOT_RECORD` when the target is a
  value, a list, an extracted node, a record the run built, or anything but one stored record.
  Why: each passed the save and failed at run time.
- **`_resources` only on an extraction's result** (`MOV_RESOURCES_NOT_EXTRACTED`). Off a system's
  record, walk the edge it declares to its files, which the message names from the schema: email,
  Gmail and WhatsApp `Attachments`, Slack `Files`, the knowledge graph `Resources`. Why: the
  reserved reference was read through the event's adapter whatever the record's system, and read
  nothing on the systems that had retired its bundle. Under 5 the engine no longer resolves it
  for a system's record.

- **A file is never joined into text** (`MOV_FILE_IN_TEXT`): `"Attached: ${f}"`, or a value that
  may be a file. Why: it joined as `[object Object]`. Its text is `READ(f)`
  (`"${COALESCE(READ(f), "")}"`); the file itself goes into a field that holds files.
- **A write handle's unsent file is not a file** (`MOV_HANDLE_FILE_NOT_SENT`): `READ(h.doc)`, or
  `h.doc` passed where a file is expected, when the write did not send `doc`. Why: the system
  answers with its description of the file, not a file, so `READ` failed at run time. Read the
  record back through its edge to get the file, as a walk read does; a field the write sent stays
  usable.
- **A value that may be a record, handed to a record parameter** (`MOV_CALL_ARG_MAYBE_RECORD`):
  `v = COALESCE(org, "x")` then `hp(r: v)`, an `IF` of a record and text, or a function or closure
  that returns either. Why: TypeScript's `Org | string` is no `Org`, and the engine refuses the
  value at run time. Narrow it to the record with `IS`, handle the case where it is not one, or
  fill the other arm with a record. A union of records alone is one record and still fits. A record with
  `NULL` is a maybe-absent record and fits. Inside an `IS` arm the value is the record (on every
  version, it passes as a position and enters a graph).
- **A value that may be a record, handed to a value parameter** (`MOV_CALL_ARG_MAYBE_RECORD`):
  `f(COALESCE(co, 1))` or `f(IF c THEN co ELSE 1 END)` where `f` takes `<number>`, or a name bound
  to either. Why: TypeScript's `Org | number` is no `number`. Under 3 and 4 the check said nothing,
  and the call ran with the record where the number was typed (a sum over it came out `NaN`), so
  the refusal is new under 5. Under 3 and 4 it is a warning that blocks the move up. Narrow it to
  the record with `IS` and pass a field off it, or fill every arm with a value. A plugin argument
  and a written field already refused it on every version. A built-in's argument that takes a value
  is held to the same rule: `ROUND(COALESCE(co, 1))`, `UPPER(COALESCE(co, "b"))`. Under 3 and 4 the
  built-in ran on the record as it was (`NaN`, `"[OBJECT OBJECT]"`), so there it is a warning too.
- **A call of one of several closures is held to every one of them**: a function or closure
  whose returns hand back different closures (`return made` on one path, `return label` on
  another), then `g = mk()` and `g()`. The call takes only what every closure takes (each arity,
  and an argument that fits each parameter; two closures whose parameters share no argument are
  named, `MOV_CALL_ARG_TYPE`), and its value is any of their returns, so a record a later one hands
  back is refused where it is written (`MOV_WRITE_FIELD_TYPE`). Why: TypeScript calls a union of
  function types this way. Under 3 and 4 the call was typed by the first closure alone and ran on
  whichever it reached (a record written into a text field, a number into a text parameter), so
  under 3 and 4 each is a warning that blocks the move up (`MOV_CALL_ARITY`, `MOV_CALL_ARG_TYPE`,
  `MOV_CALL_CLOSURE_RETURNS`). A declared return type (`): <() => <text>>`) narrows the closures
  to it.
- **A collection op's members are held to its function's parameters** (`MOV_CALL_ARG_TYPE`,
  `MOV_CALL_ARG_MAYBE_RECORD`): `MAP(["a"], (n: <number>) => n)`, or a function by name, under
  `MAP`, `FILTER`, `GROUPBY`, `KEYBY` and `REDUCE` (whose starting value is held to its
  accumulator). Why: the op calls the function with each member, and TypeScript refuses
  `["a"].map((n: number) => n)`. Under 3 and 4 nothing compared them and the op ran with the member
  as it was (a sum over text came out `NaN`), so under 3 and 4 it is a warning that blocks the move
  up. Type the parameter as the members are, or leave it untyped to take their type.
- **A record a `race` arm hands back reads as that record** (and so does a slot of `all`, which
  replaces `parallel`). `AT(r, 0).name`, or `h = AT(r, 0)` then `h.name`, reads the record
  the arm returned, as `AT([a, 2], 0).name` on a list does; `AT(r, 0) == null` is false. Under 4
  and earlier that slot read null while the check accepted the read, and a program pinned there
  still reads null. A move up across 5 warns a read of such a receipt (`MOV_RECEIPT_RECORD_SLOT`).
- **`count(xs)` counts every item of a list, an empty one (null) included**, as TypeScript's
  `.length` does. Why: `count` is the one way to ask a list's length from 5 (`LENGTH(xs)` is
  rewritten to it), and `LENGTH` counted every item. Under 4 and earlier `COUNT` skips empty items,
  and a program pinned there still does. A move up across 5 warns a count of a list that may hold an
  empty item (`MOV_COUNT_COUNTS_EMPTY`). The rewrites `LENGTH(xs)` → `count(xs)` and `EXISTS(xs)` →
  `count(xs) > 0` of a list keep the meaning, and are marked safe to apply automatically.
- **A hop over records the run already holds keeps its ORDER BY and LIMIT**: an extraction's
  entities (`deals-[c:company ORDER BY c.rank]->`), a `node { … }` or `graph { … }` literal's
  entries and the records written onto a local node, in a block head, an expression and `exists`.
  Under 1 to 4 those two were silently not read there (only `exists` read them). Why: a hop means
  the same thing whatever it walks over. A move up across 5 warns each such hop
  (`MOV_IN_MEMORY_HOP_ORDER`): its result may change.
- **`found != null` on the records a block returned says whether it returned any**, as
  `EXISTS(found)` does. Why: from 5 `!= null` is how a program asks what `EXISTS` asked of a
  value. Under 4 and earlier those records always counted as present, so the test was always true,
  and a program pinned there still reads it so. A move up across 5 warns each such test
  (`MOV_PRESENCE_OF_RETURNED`).
- **`parallel` is retired for `all`** (`MOV_PARALLEL_RETIRED`). `all` is the same join with its
  functions passed as arguments, as TypeScript's `Promise.all` takes its promises:
  `r = await parallel([a, b])` is `r = all(a, b)`, which the diagnostic applies for arms written
  down. The answer is the list of what each arm returned, in argument order, so `AT(r, i)` reads
  what the receipt's slot did. It takes `MAP`'s `concurrency` and `onError` as a settings record
  written last (`all(a, b, { concurrency: 2 })`); every arm runs at once without one, and an arm
  whose failure `onError` forgives leaves its slot null. Arms built at run time are rewritten by
  hand, naming each function. The `parallel { … }` block refusal points at `all` under 5.
- **The extraction keyword is retired** (`MOV_EXTRACT_KEYWORD_RETIRED`): `x = extract from [a, b]
  { node c: "…" { … } }`, with its inline node shapes and `through […]` stages. An extraction is
  the call over a declared node shape: `extract(content, Shape, { tier })` for each record the
  content holds, `extractOne(…)` for the one it describes, and a plugin is called as a function
  (the handbook's enrichment example composes them). Why: one way to extract, whose shape is an
  ordinary declaration. The diagnostic's fix declares the tree as `node XShape` (named after the
  binding, numbered past a name the file holds) and writes `x = extractOne([a, b], XShape, {
  tier })`: the one record the keyword's result was, its fields and nodes read as before. It is
  never applied on its own: that record may be absent where the keyword's result never was (a
  field read off it then needs a fallback), an untyped field becomes `<text>`, and the model is
  asked through the call's prompt. A `through […]` stage has no fix, since no composition of
  plugin calls is provably the same: rewrite it as the enrichment example does.
  **The Rust engine no longer runs the keyword on any version** (its code is deleted). A
  version 1–4 automation holding one still runs on the TypeScript engine, by its version,
  exactly as before.
- **A block's walk off a record that may be absent is refused** (`MOV_ABSENT_REQUIRED`, from
  version 5): `found-[c:company]-> { … }` where `found` is an `extractOne(…)` answer, a `match`
  that may find nothing, an unguarded pick (`only(…)`, `first(…)`, `rows[0]`). Why: the run does
  not skip such a block when the record is absent, it fails at the walk ("'found' is nothing, and
  a hop walks from a POSITION"), on every version and both engines; the checker had read it as a
  block that runs zero times. Guard the walk: `if (found != null) { found-[c:company]-> { … } }`.
  Under 1–4 nothing changes (a saved automation runs whenever the record is found); a move up
  across 5 is an upgrade warning, which holds the pin. The write-site refusal of the same records
  no longer offers the block as a way out from 5.
  A guard is any branch that always leaves (`fail(…)`, a `return`, an `if` whose every arm and
  `else` leave): below it the record counts as present, as below `if ISNULL(x) { ERROR(…) }` on
  1–4, and `x != null && …` sees `x` present on the right side. Nothing else narrows.
- **A null test on an extracted `<text>` field is refused for the call's records too**
  (`MOV_PRESENCE_TEST_ON_TEXT`, from version 5): `if (r.title != null)` where `r` is a record
  `extract(…)` or `extractOne(…)` handed back and `title` is `<text>`. Why: a text the model did
  not find is `""`, never absent, so the test always answers the same; the keyword's result has
  been refused since version 2, and versions 3 and 4 let the call's through. Annotate the field
  `<text | null>` to keep the test, or test `r.title != ""`. Under 3 and 4 nothing changes; a
  move up across 5 is an upgrade warning, which holds the pin.
- **`race` and `all` take their arms as arguments** (`MOV_COMBINATOR_ARMS_ARE_ARGUMENTS`):
  `race([q, t])` is `race(q, t)`, which the diagnostic applies. Why: a closure is not data, so there
  is no list of them to pass. A name that is not a function is refused where it is passed
  (`MOV_COMBINATOR_ARM_NOT_FUNCTION`).
- **No `await` on `race` or `all`** (`MOV_COMBINATOR_NO_AWAIT`): `r = await race(q, t)` is
  `r = race(q, t)`, which the diagnostic applies. Why: `await` marks only where the run itself
  parks (a sleep, an until, an answer read with `await FIRST(…)`), and a combinator does not park
  by itself; its arms may, and the run parks where they do. Versions 1 to 4 keep `await race([…])`
  and `await parallel([…])` exactly.
- **A callback's call that leaves its function a parameter open** (`MOV_CALL_ARITY`):
  `callback(() => book("Acme"))` where `book` takes two. Why: `() => f(x)` is a closure that takes
  nothing, so, as in TypeScript, it passes every argument itself; what the platform sends when the
  callback fires is a parameter the closure declares (`callback((d: <date>) => book("Acme", d))`).
  `callback(book)`, a function named bare, still leaves every parameter to the platform. Versions
  1 to 4 keep `callback(book("Acme"))` filling the last parameter at fire time. The diagnostic's
  fix writes the closure from `book`'s own declaration (each open parameter under its name and
  type). It is not applied on its own: both engines refuse to run the old form at fire time, so
  the rewrite turns a run that failed into one that fires.
- **A package of plugins imported without a name** (`MOV_V5_IMPORT_NEEDS_ALIAS`, the fix adds
  one): ``import { `@lf/web` } from plugins``. Why: its members are called through the name after
  `as` (`web.fetchUrl(u)`), and a tag is no name a program can write, so nothing could call them.
- **A record value handed to a plugin's text input** (`MOV_CALL_ARG_MAYBE_RECORD`):
  `research({ context: s })`, or a value that may be one. Why: as TypeScript refuses an object
  for a `string`, a text input takes text. Under 3 and 4 the record was passed through as it was,
  so there it is a warning that blocks the move up.
- **A value that may be one of several records reads only what every one offers**, as a
  TypeScript union. One rule types an `IF`, a `COALESCE`, a function's returns, a list literal's
  members and `MULTI`. Records of one type are that type (`A | A` is `A`). Records of different
  types (People or Companies) read a field every member has as the union of its types, and a field
  one lacks is `MOV_UNKNOWN_PROPERTY`, naming it. No arm is preferred: a field one arm proved present
  is present only when every arm proved it, and a function is no longer typed by its first return.
  Why: each ran unchecked (a missing field read null, or a missing value was written). Under 3 and 4
  what the rule refuses is an upgrade warning.
- **The same rule reaches three more places.** Calling one of several closures hands back the union
  of their records, so a read one record lacks is `MOV_UNKNOWN_PROPERTY`. A walk or a linked write
  off a held list of records (`both = [lead, co]`, then `both-[:Manager]->`) asks every member, so
  an edge one lacks is `MOV_TRAVERSE_UNKNOWN_EDGE` or `MOV_LINKED_UNKNOWN_EDGE`. An `IF` of plain
  values is what either arm may be: `IF c THEN p.Name ELSE p.Email END` may be absent, so a
  required field refuses it (`MOV_ABSENT_REQUIRED`). Why: each was untyped and ran unchecked. Under
  3 and 4 what this refuses is an upgrade warning; a closure value is called only from 5.
- **An undescribed event written into a json field is refused** (from version 5). An event whose system the catalog does not describe is still a record. Written into a json field (whole, inside a value, through a name, or handed back by a closure) it is refused at save (MOV_WRITE_FIELD_TYPE), as a described one is; before, the run wrote the engine's own description of it. A second name for it keeps the read refusal (MOV_EVENT_UNDESCRIBED). Versions 1–4 unchanged.
- **A file-level value holds a value only** (`MOV_FILE_VALUE_RUNS`, from version 5). A call to a function or a plugin (written whole or nested in the value), a write, an extraction, a walk, a wait, a callback or a node there is refused at save. The engines already failed such a run; a file's values are worked out before every run and again on every resume, so a call there would run, and spend, each time. A literal, a built-in's value, a closure and a construction stay.
- **A walk inside an expression off a record that may be absent is refused too** (`MOV_ABSENT_REQUIRED`,
  from version 5): `count(found-[c:company]->)`, `exists(found-[c:company]->)`, a hop read in a write
  field (`found-[c:company]->.name`), a hop in an interpolation or a condition, where `found` is an
  `extractOne(…)` answer, a `match` that may find nothing, an unguarded pick. Why: the run fails at the
  hop when the record is absent, as it does for a block, and the checker said nothing. `exists(found)`
  has no hop and answers false for an absent record, so it is allowed. Guard the walk:
  `if (found != null) { … }`. Under 1–4 nothing changes; a move up across 5 is an upgrade warning,
  which holds the pin.

- **Forms the engine does not run are refused at save** (from version 5; each message names the
  spelling that does run). Why: each passed the check and failed the run.
  - A linked write or match whose target walks more than one edge (`MOV_WRITE_MULTI_HOP`):
    walk to the parent in a block, then write off its alias.
  - A walk with no root, as a block head or in an expression (`MOV_WALK_ROOTLESS`): name the
    record it starts at. Only a rootless `exists(-[…]->)` inside a hop's WHERE or ORDER BY has a
    record to walk from (the one that hop lands on), so it stays, and it now also runs over a
    record the run built (an extraction call's nested record).
  - `unique by` on a write to a declared node (`MOV_WRITE_SHAPE_UNIQUE`): the record lands in
    memory, so there is nothing to find it in.
  - `KG_VALUE(…)` and `KG_EXISTS(…)` (`MOV_KG_QUERY_RETIRED`): walk the graph instead.
  - `await` on a name holding a list of records (`MOV_AWAIT_ON_LIST`): an await parks on one record.
  - A record written as the value of a field that is a relationship (`MOV_WRITE_LINK_FIELD`; before
    5 an info nudge): write off the record, or link the two after the write.
  - A walk off a json value (`MOV_JSON_HAS_NO_EDGES`): a json value has no relationships; read a
    key with a dot.

### Language version 5, Dancing Wren: it runs as Rust does, not as JavaScript did

Version 5 runs only on the Rust engine, so the machinery that copied JavaScript's quirks is gone.
Each line is a difference a version 5 run can show; versions 1 to 4 are unchanged.

- **Numbers print with Rust's shortest digits.** On a 17-digit tie the last digit can differ:
  `TEXT(16086.196899414062)` is `"16086.196899414063"` (JavaScript printed `…062`); both read
  back as the same number. The layout is unchanged (`1e+21`, `1.5e-7`, `0.000001`).
- **Letters and numbers are Rust's.** A FUZZY match's words split on what `char::is_alphanumeric`
  refuses, so a combining vowel sign no longer breaks a word (`हिंदी` is one word; it was `ह` and
  `द`). The CHUNKS entities estimate reads capitals with `char::is_uppercase`.
- **A regex group name is ASCII** (`$`, `_`, letters, digits): `(?<𝒜>.)` is a malformed pattern.
- **ONLY's failure quotes its argument as you wrote it.** `ONLY( [a,  b] )` fails with
  `ONLY([a,  b]) says there is exactly one, and there are 2.` (before, it re-spelled the
  expression in the old formula grammar).
- **LOWER and UPPER use Rust's Unicode tables** (Unicode 17; Node's ICU was 16). Letters Unicode 17
  gave a case now map: `UPPER("ꟓ")` is `"꟒"` (it stayed `"ꟓ"`). `ʕ` is no longer a cased letter, so a
  sigma beside it can lower differently: `LOWER("ΑΣʕ")` is `"αςʕ"` (it was `"ασʕ"`).
- **REGEX_EXTRACT reads whole characters and no Annex B.** `.` matches a whole emoji
  (`REGEX_EXTRACT("x😀y", ".(.)")` is `"😀"`; it was half of it); `\u{1F600}` names one. An octal
  escape (`\1` with no group was U+0001), `\c` without a letter and an unknown letter escape
  (`\p`, `\a`) are malformed patterns, so the call is absent. Escaped punctuation (`\-`, `\@`)
  is still itself. Groups nested past 1,000 deep are malformed (they were handed to TypeScript).
- **A date-time text is ISO 8601 / RFC 3339 only, and no offset means UTC.** `DATETIME("2024-03-05T10:00")`
  is `2024-03-05T10:00:00.000Z` whatever zone the host runs in (it was read in the process's local
  zone). A day the month lacks or the hour 24 is no date-time (`"2026-02-30T00:00Z"` rolled over
  to March 2). A comparison reads only ISO texts as dates: `"item 3" < "item 12"` is false, as
  texts (V8 read both as dates and said true); `true < "9"` no longer orders. Written dates
  (`DATE.PARSE("12 March 2026")`) are read as before.
- **Self-hosting: the engine's `builtins.function` request is gone.** A version 5 run never asks
  the TypeScript standard library for a reading; an unknown function fails the run
  (`MOVENG_RUNTIME: unknown built-in function`).
- **ROUND rounds a half away from zero:** `ROUND(-2.5)` is `-3` (it was `-2`); `ROUND(2.5)` is
  still `3`.
- **A number read from text is a plain decimal.** `NUMBER("0x10")` is absent (it was 16);
  `"0b101"` and `"0o17"` likewise. `"Infinity"`, `".5"` and `"5."` still read.
- **Whitespace is Rust's.** TRIM and a number read from text strip U+0085 and no longer strip
  U+FEFF (`TRIM("﻿ x")` keeps the mark); a regex's `\s` follows suit.
- **Fixed decimals round a tie to even.** A figure with a fixed number of decimals (compact
  numbers, a run's cost in its trace) rounds an exact tie to even: a cost of 0.03125 dollars
  shows `$0.0312` (it showed `$0.0313`).
- **Texts order by code point.** An ORDER BY, SORT or `<` over texts puts `"｡"` (U+FF61) before
  an emoji; JavaScript ordered by UTF-16 unit and put it after.
- **An empty text is no number.** `NUMBER("")` and `NUMBER("  ")` are absent (JavaScript's
  `Number("")` made them 0).
- **Self-hosting: values cross between the engine and its host as plain JSON.** A list is
  `["l", items]` and a map `["o", entries]`, in its own key order. `NaN`, `±Infinity`, `-0` and
  JavaScript's `undefined` cross as `null`; a lone surrogate crosses as U+FFFD. Nothing crosses by
  identity: an adapter that hands back the same object twice hands the engine two equal maps,
  and an object it changes after answering is not seen to change. A built-in function or
  `Object.prototype` no longer crosses; an adapter answering one is refused as any other
  non-JSON value is. A map member holding nothing is left out, as `JSON.stringify` leaves it.
- **A map is a map.** `__proto__` is an ordinary key and name: `{ __proto__: 1 }` holds it, a
  spread copies it, GROUPBY and KEYBY file under it, and a binding, a parameter, a field or a node
  may be called `__proto__` (`MOV_NAME_PROTO` and `MOV_SHAPE_FIELD_PROTO` now apply before
  version 5 only). Reading a key a map lacks is absent, whatever its name: `m.constructor` and
  `m.toString` were JavaScript's built-ins. `TEXT(m)` is `"[object Object]"` whatever keys `m`
  holds (a `toString` key no longer changes it). An extraction reply's field named after a
  built-in (`constructor`) reads as the reply wrote it.
- **A map keeps its keys in the order they were first set**, a number-like key included:
  `{ z: 0, "10": 1, "2": 2 }` lists `z`, `10`, `2` (JavaScript listed `2`, `10`, `z`). TEXT.SERIALISE
  still sorts keys, as texts: `"10"` before `"2"`.

- **A text counts and cuts by character.** `Text.length("😀 smile")` is 7 (it was 8: JavaScript
  counted an emoji's two UTF-16 units). `Text.split(t, "")`, a spread of a text, `Text.chunks`
  and every cut (a trace's 300-character prompt, a value cut at 200, a file bounded for the
  prompt) keep an emoji whole; nothing a run makes holds half of one. Self-hosting: a lone
  surrogate a host's JSON escapes (`"\ud83d"`) is read as U+FFFD, and a parked state, a trace or
  an error no longer writes the `\udXXX` escape back.
- **A field the record lacks reads nothing**, as it does on 1–4. Before, it read null, a value, so
  `node { body: msg.missing }` held a `body`, an `IS` test counted it present, and a write sent
  `body: null`. A field the record holds as null still reads null. For embedders: an
  `adapters.call` answer of nothing is `{}`, with no `result`.
- Not a run difference: the Rust engine's test fixtures for the built-ins, regexes, CHUNKS, file bounds and mixed-key sorts hold Rust's own answers, no longer regenerated from the TypeScript engine.

### Language version 5, Dancing Wren: new

- **`fail("…")` inside an expression**: `coalesce(x, fail("no x"))`, `c ? a : fail("…")`. It
  never returns, so its type is TypeScript's `never`: a choice between it and a value is that
  value (`coalesce(m, fail("…"))` is `m` present), and it fits any type. An `else` arm knows its
  condition false, and the code after a binding whose arm only fails knows what that arm ruled
  out (`y = m != null ? m : fail("…")` proves `m` present below). The run fails with the message
  exactly as the statement `fail("…")` does. Under 4, `ERROR` inside an expression stays
  `MOV_FUNCTION_UNKNOWN`.
- **`sort` by a function key**: `sort(xs, (r) => Text.lower(r.name), { order: "desc" })`. The
  function runs once per member with the member bound to its parameter, so a name inside it is
  never a field read in the member's scope, and an outer variable can never hide a field. The sort
  is stable and a missing key sorts last whichever the order, as `SORT` did. A key that answers a
  record or a value with named parts is refused (`MOV_SORT_NEEDS_KEY`), one that answers several
  values is `MOV_ORDER_KEY_MULTI`, and the one setting is `order` (`MOV_COLLECTION_OP_CONFIG`
  otherwise). The upgrade rewrites ``SORT(xs, `field`)`` to `sort(xs, (r) => r.field)`; the fix
  is marked safe only where no variable named `field` (or `r`) is in scope, because the old key
  read such a variable first.
- **A closure is not data** (`MOV_CLOSURE_NOT_DATA`). A closure lives in a variable (`g = label`,
  a call that answers one), in a parameter, or is passed as an argument to a parameter that takes
  one (`MAP(xs, (x) => …)`, `race(a, b)`, `all(a, b)`, a closure-typed parameter). It is never an
  operand of a value expression: `IF … THEN a ELSE b END` or `COALESCE(a, b)` choosing between
  closures, a comparison, interpolation, arithmetic, `NOT`/`AND`/`OR`, a condition, or a built-in's
  argument that is not its function. Refused: a closure as a list's element, a record or map's value (`{ g: label }`), a field
  written, a spread, a `MAP` whose function returns one, `GROUPBY` or `KEYBY` over closures, a
  `race` or `all` arm that returns one, and a type whose list element or record key is a closure
  (`<() => <text>>[]`, `<{ run: <() => <text>> }>`). There are no methods: a dot on a record or
  map always reads a field, and `box.g()` is `MOV_FUNCTION_UNKNOWN`, as `o.nope()` is. Under 4 a
  closure is no value at all, and a closure written in a list stays `MOV_EXPR_CLOSURE_POSITION`.
- **A value that is a closure is called**: a bound closure (`g = () => …` then `g()`), a function
  declared with a name read as a value (`g = made`, `() => made`, `return made`), a closure a call
  returns, or a closure-typed parameter. The call's type is what the closure returns, records
  included, so the record-in-data rules see a record it hands back. A value that may not be a closure, or whose type nothing shows, is refused where
  it is called (`MOV_CALL_NOT_MOVEMENT`). A body that is one call, `(f) => f()`, returns the call:
  a callee that waits parks the run, and one that returns nothing makes the closure return
  nothing. A body that is a combinator, `() => all(f, g)`, returns its answer.
- **A closure's type is written `<(params) => <return>>`**, TypeScript's function type:
  `handler: <(c: <Company>) => <text>>`, or a declared return. A closure-typed parameter is called.
  A closure fits the type with contravariant parameters (fewer is fine) and covariant returns
  (`MOV_CALL_ARG_TYPE` otherwise), and one written in place is an argument, its parameters typed by
  the type. Under 4 it does not parse.
- Adapter protocol: a type's describe may declare `deletable: true` (optional; absent means no).
  Attio, Affinity, Airtable, Evertrace (not signals), the knowledge graph and Valuations declare it
  where they delete. No protocol version bump: the field is additive, but under language version
  5 a remote adapter that does not declare it has every `delete` refused.
- The knowledge graph's `Resources` edge is walked by its name on every version
  (`c-[f:Resources]-> { … f.URL … }`), its landing typed with `Name`, `URL` and `Type`. The
  adapter matches it by its reserved address, so a team's ontology edge named `Resources` stays
  the ontology's.

- `-[f:_resources]->` reads off a record an extraction call found (`extract`, `extractOne`), and
  off its nested records: the content the call read, a FILE resource per file and a TEXT one per
  text. Before, the checker refused it. A paused run keeps them (park state: a `nodePosition` may
  carry `resources`).
- A built-in call on a line by itself (`Text.upper(x)`) parses, and the checker reports it as a
  value nothing reads, instead of a parse error.
- A node declared or written inline with a field or nested node named `__proto__` checks: the
  TypeScript checker threw on it.

### Language version 5, Dancing Wren: where it runs, and pauses

- **A run's engine is its pinned language version, with no fallback.** Version 5 and later run on
  the Rust engine, 1 to 4 on the TypeScript engine. The Rust engine refuses a run pinned below 5
  by name (`language_version_runs_on_typescript`) before it asks anything, and the TypeScript
  engine no longer runs version 5.
- **The checker is the one gate.** The Rust engine no longer screens a program before it runs
  (admission is gone). A construct it does not run fails the run where it is met
  (`MOVENG_UNSUPPORTED`, naming the reason), possibly after earlier writes; a checked program that
  reaches one is a checker or engine bug, and a test runs every version 5 program in the repository
  to catch it.
- A parked state the Rust engine cannot read fails its resume, naming why. A version 5 run the
  TypeScript engine parked (under the old emergency switch) cannot resume and fails saying so; a
  version 4 run a Rust park left resumes on the TypeScript engine.
- The Rust engine runs an extraction call's written `model` when the run carries no model list (a
  custom embedder), instead of refusing it: the checker held the model to nothing, so the host's
  model call answers for it.
- A host in any process zone runs version 5 alike: a date-time with no offset is UTC, so the shim
  sends no zone, and a process under a zone `Intl` cannot name (`TZ=GMT+3`) no longer fails its runs.
- **A paused version 5 run resumes on the library text it paused with.** Before, a resumed run read the libraries it imports from the team's saved files as they were at the resume, so an edit while it waited reached the rest of the run (code already parked kept its own copy). Now the pause pins every library the run linked, and the whole resumed run reads those texts. The movement's own text was already pinned to its version. Versions 1–4 are unchanged.
- **Park state contract version 2** (docs/contracts/park-state.md), written and read only by the Rust engine (language version 5 on). A paused run keeps all of its run state as before; code (a closure, a kept walk, a body-local node declaration, a run-time arm) is named by its place in the pinned program instead of carried as its syntax tree, and a collection op by its span. The TypeScript engine (versions 1–4) writes and reads version 1, and refuses a version 2 state by name. No version 2 state predates this (version 5 is unreleased).
- **Library texts a pause pins are kept once, by hash.** Self-hosted Postgres gains `automations.park_library_source` (migration `20261016_120000_park_library_source`); `lf` gains a `park_library_source` table in its state file. An embedder may serve the new optional host family `park.sources` (`save`, `load`); without it, a pause carries each library's text itself.
- `lf` refuses a project, or a parked run, pinned below version 5, saying to run `lf upgrade`.
- Self-hosting: `MOVEMENT_ENGINE`, `MOVEMENT_ENGINE_FALLBACK`, `MOVEMENT_ENGINE_DRY_RUN_EVERY` and
  `MOVEMENT_ENGINE_V5_ON_TS` are retired, and boot refuses any of them set. The admission dry run,
  its daily roll-up and `pnpm engine:refusals` are gone. `GET /api/v1/system/engine-stats` answers
  only the Rust segments' counters.
- Self-hosting: the `trigger_run.engine_reason` column is dropped (it was always null), by an
  ordinary migration operators run normally; the operator run views no longer carry
  `engineReason`. `engine` stays.
- For embedders: `movement.wasm` no longer exports `eval_expression`, and `movement-lang` no longer
  exports `callEvalExpression`.
- **The Rust engine runs forms it used to refuse as unsupported:**
  - a walk off a name holding a value starts from the records it holds: one record is itself, a
    list is each of its records, and anything else adds nothing to walk from (so a walk off a value
    that found nothing counts 0, and `exists` is false);
  - a walk from a callback inside an expression (`count(cb-[k:Called]->)`), reading the calls
    recorded so far, as a block over the callback does;
  - an `await` on an edge of a record the run read rather than wrote (the event, a walk's landing,
    or one record a value holds), asked of that record's system by its own id;
  - a kept (`lazy`) walk read as a bare value (`count(people)`): the records it lands on at that
    read, across a pause too;
  - the event read as a bare value (`coalesce(msg, r)`): the record that fired the run.
- **Endings that depend on what the system answers are run failures** (`MOVENG_RUNTIME`), not
  refusals by construct: an `await` on a system that cannot be awaited, or on a value holding
  nothing; an integration function such as `DOMAIN_OF()` written to a field whose system does not
  offer it; a collection op over a value that read as empty.
- **A host answer of the wrong shape ends the run with a coded runtime error** naming the host call
  and what was wrong (for example "the host's lookup.resolveActingUser answered something
  malformed: expected the principal's `id` as text, got nothing"). Before, the run ended with a raw
  JavaScript error. Covered: the acting user, a plugin's result (a `records` list must hold
  objects), a callback's calls, an awaitable adapter's resolution, a refetched record, and a file
  reader's `unreadable` reason.
- A paused run whose saved state names code the program does not hold (or a library it does not
  link) fails its resume up front, before anything runs (`resume_state_code_does_not_read`).
  Before, it failed partway through.
- A run whose host names a function taking a value as its entry fails saying the function is a
  callee, no longer that the checker should have caught it.
- The `unreproduced: true` marker beside the Rust engine's own refusals is gone: nothing read it.
  Such a refusal still ends the run as `MOVENG_UNSUPPORTED`, never forgiven by `onError`.
- The dev loop's scripts and fixtures that ship movement source (`pnpm dev:whatsapp setup`,
  `dev:airtable`, `dev:dealroom`, `dev:granola`, `dev:telegram`, `dev:gmail`, `dev:evertrace`, the
  `verify_*` probes, the `.mvt` fixtures) are written in the version 5 spelling.

### Self-hosting: the bundled object store is SeaweedFS (action needed if you used the bundled MinIO)

- **The compose bundle's object store is now [SeaweedFS](https://github.com/seaweedfs/seaweedfs)
  (`chrislusf/seaweedfs:4.48`, Apache-2.0), not MinIO.** Why: MinIO no longer publishes container
  images, so every pull of `minio/minio` — including the tag the bundle pinned — is refused, and a
  fresh installation could not start its file store. The service is `objectstore` on a new volume,
  `objectstoredata`; its profile is `objectstore`, and `minio` in `COMPOSE_PROFILES` still starts it.
  Setting `AWS_S3_ENDPOINT` parks it exactly as before. Nothing changes for an installation that
  names its own object store.
- **If your installation used the bundled MinIO, its files stay in the `miniodata` volume and the
  upgraded installation does not see them until you act.** Nothing deletes that volume (the compose
  file no longer names it, so not even `down -v` reaches it). Two safe options, both through the new
  `deploy/legacy-minio.yml` override, which runs your old MinIO from the image already on your
  machine: **(a)** keep MinIO as your own store — add the override to `COMPOSE_FILE` and point
  `AWS_S3_ENDPOINT=http://minio:9000` and the other `AWS_*` values at it; or **(b)** copy the bucket
  into SeaweedFS once — `docker compose -f docker-compose.yml -f legacy-minio.yml run --rm
  copy-from-minio` (rclone copy + check, keys unchanged, MinIO only read) — then remove the old
  volume by hand when you are satisfied. The exact steps are in deploy/SELF_HOSTING.md, "Upgrading
  from the bundled MinIO".
- **`./up.sh` now refuses to start** when the bundled store is in use, `<project>_miniodata` exists
  and `<project>_objectstoredata` does not, naming the two paths above; `--fresh-objectstore` (or
  `LF_FRESH_OBJECTSTORE=1`) is the explicit opt-in to an empty store. A bare `docker compose up`
  is not blocked (containers cannot see host volumes) but logs a WARNING when the config volume
  holds `minio_password`. The copy's check is `rclone check --one-way --size-only`.
- The bundled store's credential is a new file in the config volume, `objectstore_password`;
  `minio_password` is left where it is for option (a) and the copy.

### lfr-llm

- **The Rust `lf` calls models.** `lf-host` serves the engine's `ai(...)` and extraction model
  requests on the `anthropic` credential in the secrets file (`api_key`, and `base_url` for another
  endpoint speaking the Messages API; `https://` endpoints work, so the default `api.anthropic.com`
  is reached directly). Each call is priced from the same table the TypeScript `lf` reads
  (`packages/movement-engine/lib/models/prices.json`) and charged to its run under `model:<name>`,
  to the microdollar the TypeScript `lf` charges; a model with no price warns once and counts as
  free. A reply cut off at the output ceiling is continued, one that spent the ceiling thinking is
  asked again one effort lower, and a failed request is retried with the TypeScript `lf`'s backoff,
  except that a 4xx other than 408, 409 and 429 is not retried. The identity judge is still
  declined, as in the TypeScript `lf`.

### Security

- WhatsApp deliveries to a subscription's own webhook address (`/api/public/webhook-sync/inbound_whatsapp/...`)
  are now checked the way Meta signs them: the `X-Hub-Signature-256` header, keyed with
  `WHATSAPP_WEBHOOK_SECRET`, the same secret the main WhatsApp address uses. A missing or wrong
  signature, or no `WHATSAPP_WEBHOOK_SECRET` set at all, gets a 401 and nothing is delivered. Set
  `WHATSAPP_WEBHOOK_SECRET` if you point Meta at a subscription address. The main WhatsApp address
  also now answers a signed delivery for some other Meta product with 200 instead of leaving the
  request hanging.
- A credential is never a value, on every language version (`MOV_CREDENTIAL_NOT_A_VALUE`). Its name
  is allowed only as the `credentials:` argument where an integration is set up; the host resolves
  it there. Every other use is refused when you save: bound to a name, read with a dot, put in a
  string or a prompt, compared (with a null test too), passed to a function or a plugin, returned,
  or written into a field. Why: it is a security boundary, and every such use already failed at
  run time. The engine also stops answering a null test on a credential without reading it.
  `MOVEMENT_ENGINE=rust` does the same. The Rust engine also no longer hands out the name of the
  credential an integration was set up with, should an integration ever be held as a value.

### Changed

- The API's WebAssembly artifact (`movement.wasm`) is 1,271,541 bytes gzipped, down from
  1,527,856: the Rust engine runs only version 5 and later, so what it kept to answer as the
  TypeScript engine does is gone (admission, the expression-evaluation export, syntax trees in
  parked state). That is under CI's failure line of 1,572,864 bytes (1.5 MiB) by 301,323 bytes.
  The browser's parser artifact (`movement_parser.wasm`) is 362,824 bytes gzipped.
- **A program that runs on the Rust engine is checked by the Rust checker.** Every run on the Rust
  engine (an automation pinned to version 5 or later, any run under `MOVEMENT_ENGINE=rust`, every
  `lf` run, and their resumes) is checked inside the engine, with no `check.program` request to the
  host; saving, validating, upgrading and the deploy check of a movement pinned to version 5 or
  later use the Rust checker too, and so does `lf check`, so an author sees exactly the diagnostics
  the run enforces. Versions 1 to 4 keep the TypeScript checker, as do the editor's live
  diagnostics and completions for now. The two checkers give the same diagnostics, in the same
  order, on the whole versions 1 to 5 corpus. Nothing to set.
- **An automation runs on the engine its language version runs on.** `MOVEMENT_ENGINE` now defaults
  to `by-version` (was `ts`): an automation pinned to version 5 runs on the Rust engine, one pinned
  to 1 to 4 on the TypeScript engine, as before. A version-5 run the Rust engine refuses fails with
  the reason rather than quietly running on TypeScript. A run keeps its engine for its whole life:
  a parked run resumes on the engine its row's `engine` names. `MOVEMENT_ENGINE_V5_ON_TS` (new,
  optional, `false`) is the emergency switch: `true` runs new version-5 runs on the TypeScript
  engine (a run the Rust engine parked still resumes there). Why: version 5 is the Rust engine's
  language, and the TypeScript engine goes once nothing is pinned below 5. `rust` and `ts` still
  force one engine for every version, for testing. Boot now refuses `MOVEMENT_ENGINE_FALLBACK` set
  beside anything but `MOVEMENT_ENGINE=rust`, and the switch beside `rust` or `ts`. The admission
  dry run now counts only version-5 runs the TypeScript engine runs (every run under `ts`).
  Version-5 runs parked before this release were recorded as engine `ts` and finish on the
  TypeScript engine, so operators will see some version-5 runs on TypeScript after the upgrade.
  A version 1 to 4 run always resumes on TypeScript, which reads a Rust engine's parks.
- `MOVEMENT_ENGINE=rust` speaks language version 5 as the TypeScript engine does: a `_resources`
  walk off a system's record fails with the same error under 5 (versions 1 to 4 read it as before),
  the knowledge graph's `Resources` edge is walked by its reserved address on every version, and a
  catalog that declares a type `deletable` or an edge `resources` loads in the Rust engine. It runs
  version 5's `all(f, g, { concurrency, onError })` and `race(f, g)` whole, with the same parks and
  traces as the TypeScript engine: `concurrency` bounds how many arms run at once (an arm that waits
  frees its place), and `onError` `warn` or `ignore` leaves a failing arm's slot null, before or
  after a wait.
- `MOVEMENT_ENGINE_FALLBACK` (new, optional): `ts`, the default, runs on the TypeScript engine a run
  `MOVEMENT_ENGINE=rust` sends to Rust and Rust refuses, as before; `none` fails that run with the
  refusal's reason instead, and needs `MOVEMENT_ENGINE=rust` (boot refuses it otherwise). Under
  `none` a resume that answers a question (`resume_answer`) or defers a race's settlement
  (`resume_defers_race_settlement`) fails too, so set it only once the refusals report is empty,
  resume reasons included. Every automation run's row now records `engine` (`ts` or `rust`, for its
  latest segment) and `engine_reason` (the first reason the Rust engine's admission gave for not
  running it, `admitted` when it would take it or ran it, `shim_fault` when the Rust engine faulted
  in the shim, or `ended_at_check` when the run failed its check before either engine ran it,
  neither of which is an admission reason; empty when the dry run was skipped or faulted), shown in
  the operator run views; a deploy applies the new columns, null on earlier runs.
- `MOVEMENT_ENGINE=rust` runs more automations whole instead of handing them to the TypeScript
  engine: `@user_*` and `@actor_*` keys, an integration's field functions, `AI()`, `FILE()` and
  `READ()`, `IS <Declaration>` of a system's record, a records-output plugin's call and every plugin
  argument form, closures called by name, the extraction call (`extract(…)`, `extractOne(…)`), calls
  written inside an expression (a closure's, a plugin's, an extraction's), `ONLY` of any expression,
  `write m.k { … }`, collection ops with `concurrency`, and the file scope as the TypeScript reads
  it. The deployment's `EXTRACTION_TIERS` now reaches the Rust engine too, as run input, so a tier's
  model and effort are the same on both engines. New refusal reasons that can appear in a run's
  `engine_reason`: `nested_movement_call`, `nested_call_form`, `extract_call_shape`,
  `extract_call_settings`. Nothing to set.
- An extraction call's `model` is held at run time to the models this deployment reaches, the list
  the editor and the save already check it against, on both engines. A run whose saved catalog
  carried no model list could name a model the code knows but this deployment has no credentials
  for, pass, and fail at the provider; it now fails before the call, naming the models this
  deployment reaches. Nothing to set.
- A parked run's reason is no longer limited to a fixed list at the database: the core keeps
  `timer`, `await` and `limit`, and a unit (no unit writes its own reason yet; `ask` was a legacy
  value) may park under any other non-empty reason. The column loses its default of `ask` (migration
  `park_reason_unit_owned`). Rows already parked as `ask` are untouched. Nothing to do beyond the
  normal migrate step.
- Automations background work (cron, polls, timer resumes, inbound dispatch, await wakes,
  housekeeping) now runs from the `automations.work` table through one `drain` worker. Deployments
  may run it as an in-process loop (default) or tick it externally
  (`AUTOMATIONS_DRAIN_MODE=external` + `POST /api/v1/system/automations/drain`, body capped at
  `limit` 100 and `maxPasses` 50). The boot-time orphan sweep is replaced by lease expiry plus a
  sweep every 30 seconds that fails a run whose process died mid-step, with its inbound event.
  Events within one inbound delivery may now run concurrently or out of order. In external mode only
  the tick drains; a door enqueues without draining. Each tick records the drain's pulse on
  `/healthz/workers`, and the boot log names the drain mode.
- Automations may run as several instances at once, in either drain mode. The automations advisory
  lock is gone: every entry into a run (its first firing, a wake, a callback body, a timer, an
  operator's resume or abort) holds that run's own lease, a row lease on `trigger_run` (new columns
  `lease_owner`, `lease_until`, `lease_token`; migration `per-run-lease`), so two instances never
  step one run at once. A lease lapses a minute after its holder stops renewing it. A run another
  instance is stepping is retried rather than failed: a wake looks again two seconds later, two
  seconds more each time it finds the run busy (at most thirty), without counting as a failed
  attempt, a timer looks again five seconds later, a callback tap is recorded and answered `202` and
  its body runs from a queued `fire_callback` work row once the run is free, and resuming a paused
  run answers `409` (tRPC `CONFLICT`) to be retried. Every recorded tap writes its body's
  `fire_callback` row in the same transaction as the call, so a failure after a tap is recorded can
  no longer lose its body; a tap whose row cannot be written is not recorded, and the door's error
  may be retried. A body is marked as started before it runs, so it runs at most once: a crash part
  way through leaves that body incomplete rather than running its writes twice. A call is seen by
  `cb-[:Called]->`, and resolves an `await` on it, only once its body has started, so the awaiting
  branch never runs ahead of the body. Aborting a parked run while another instance resumes it
  stamps the cancel for that resume to settle; the periodic sweep settles a stamp that resume
  missed, whatever the run is parked on (it used to cover timer parks only). The external drain tick
  (`POST /api/v1/system/automations/drain`) answers on any instance and ticks may overlap; the `503
  not_lock_holder` answer is gone. The drain result gains `deferred`: rows released for a later
  retry because their run was busy. A segment that loses its run lease (it could not renew it within
  a minute) stops at its next statement, recording and settling nothing, since another instance may
  hold the run; the statement it was in has already run, so its effects can land twice when the new
  holder runs it again. A segment checks its lease again before it settles anything, so one whose
  lease lapsed during its last statement settles nothing either. Its lease fences its writes to the
  run's parked state: once another instance holds the run, the stopped segment can no longer write a
  park row, finish or drop a leaf, clear the run's parked rows and joins, or set the run's status
  (parked, or its terminal status). A lost lease is never forgiven by a collection op's `onError`. A
  first firing stopped this way notes why on its run for the orphan sweep; run status reads (REST
  `run-status`, `listRuns`, `inspectRun`, the run views) report that note as the failure reason only
  once the run has failed. A `parked_run` leaf being resumed is now `resuming`; one left so by a
  dead instance is parked again once its lease lapses. The other units' loops still take their lock,
  so they still run on one instance.
- The five-second await poll is gone. Answering or cancelling a question now wakes the run waiting
  on it directly, through a queued wake that survives a restart. A sweep every 30 seconds wakes runs
  still parked on a closed question whose wake was lost. A fired callback also queues a wake 30
  seconds out, so a run waiting on it still resumes if the process dies before its normal wake. A
  composed deployment that never registers its in-process ask notifier logs an error on each answer,
  and runs waiting on answered questions then resume only through that 30-second sweep. Leftover
  rows of the retired `await_resume_sweep` work kind are deleted at boot.
- Remote adapters speak adapter protocol 2. Breaking for anyone who built one: requests carry
  `protocolVersion: "2"` and a server answers its `manifest` with `protocolVersion: 2`; installing
  asks the server and refuses anything older. Names on the wire are the natural display names.
  Params are validated, and a mismatch answers `bad_request` naming the path. A remote adapter can
  now make an automation wait on its system (`resolveAwait`, `wakeKeys`), push to two new doors with
  its install's own secret (`POST /api/public/adapter/<type>/emit` for new events, `/wake` to resume
  waiting runs; the optional `x-listen-fire-team` header picks the team when one secret serves
  several), page large collections (`iterateRelatedPage`), and move files by URL. A remote's webhook
  subscription must return a secret, and deliveries are signed in `x-listen-fire-signature`. The
  contract is [`docs/adapter-protocol.md`](docs/adapter-protocol.md); the dev loop's fake CRM is the
  reference adapter.
- Identity writes are now serialised across runs, not only within one. Two runs, in one process or
  several, no longer both create the same record. An identity write (`unique by`) takes a Postgres
  advisory lock on its record type in the team (one system, one record type), held for that write's
  find-then-create and released after it. The cost: identity writes to one record type in a team run
  one at a time across all runs. Updates, deletes, links and bound writes lock their own record,
  edge or binding the same way. A write waits up to `MOVEMENT_WRITE_LOCK_TIMEOUT_MS` (new, optional,
  default 60000) for another run's lock, then fails the step with `write lock timeout: <name>`; two
  runs that each hold what the other wants fail this way rather than hang. Each running segment that
  writes holds one database connection of its own for its locks, outside the shared pool, so size
  `max_connections` for one per in-flight segment (see "Automations" in `deploy/SELF_HOSTING.md`).
  Test runs lock in memory, so they never wait on a live firing.
- A resumed run whose adapter has been uninstalled, or whose credential is gone or now serves
  another system, fails naming the instance (`instance <system>(credentials: <name>) is not in the
  catalog snapshot`).
- For embedders: the movement engine reaches everything outside the program through one
  `EngineHost`: adapters, model calls, parking (with record bindings), the trace, cancellation,
  files, acting-user lookup and write locks. A run takes a `CatalogSnapshot`, the team's catalog as
  plain JSON, rather than a live catalog. `makeTestHost` builds an in-memory host for tests. See
  [`docs/engine-host.md`](docs/engine-host.md).

- Remote adapters: every call Listen-Fire makes to a remote adapter now carries `x-listen-fire-team:
  <team id>`, so a server serving several teams knows which install is calling. The push doors
  (`emit`, `wake`) refuse a body over 1 MB with 413 (the limit was 25 MB).
- A remote adapter may no longer take a slug that a built-in adapter answers to (its slug, trigger
  kinds or aliases, in any casing), nor `callback` or `ask`. Installing one is refused, the push
  doors answer 401 for it, and the webhook door never routes to it. An existing install with such a
  slug was already shadowed by the built-in at resolution; it now also stops receiving pushes.
- The webhook door queues a delivery's await wakes before it answers 200. When the adapter's wake
  keys cannot be read, or their wakes cannot be queued, the door answers 500 after the delivery's
  events are receipted and queued, so the sender's retry re-attempts the wakes without running the
  events twice. It used to log the failure and answer 200, losing the wakes.
- For embedders: `EngineHost.park` gains `wake({ segmentId, adapterType, correlationKey })`, and
  `ParkSink.commitAwaitPark` no longer takes a `resolvesNow` closure. The engine re-checks an await
  itself once the park is durable and calls `park.wake` when it already resolved, so every host call
  carries plain data.
- For embedders: the engine host boundary is JSON-complete. Every method of every `EngineHost`
  family takes one JSON request and answers one awaited JSON answer, and
  [`docs/engine-host.md`](docs/engine-host.md) is now the frozen contract, method by method (shapes,
  errors, idempotency, what the host persists, which families are optional). A test round-trips
  every method through JSON and holds the method set to the document. By family:
  - `segment`: new. `open({ runId?, teamId, languageVersion })` answers `{ segmentId }`; `close({
    segmentId })` answers what the segment's adapter calls spent.
  - `adapters`: the engine holds no live adapter. `resolve` answers the instance as data and an
    opaque id; `call({ segmentId, instance, method, args })` answers `{ result }` or `{ error }`. An
    adapter failure carries its `name` and a `detail` (`{ status?, code? }`), and the host logs the
    original at warn. `resolveFileRef` is not callable: bytes stay on the host. Credential ids are
    run input (`credentialIds`).
  - `llm` and `files.resolveFileText`: every priced call takes the run's `budget` and answers its
    `cost`, or a `budget` refusal as data. `arbitrateEntities` answers `{ index, judgeUnavailable?
    }` in place of a callback. A plugin's arguments, output and pricing come from the catalog
    snapshot.
  - `park`: a timer's `wakeAt` and a callback's `expiresAt` are ISO 8601 strings.
  - `control`: `suspendWhen` is gone (a run takes `suspendAt` addresses as input), and the cancel
    gate's reason no longer crosses.
  - `files`: `resolveFile` is gone (imports resolve from the snapshot); files cross as descriptors
    only.
  - `lookup`: `resolveActingUser` names the source instance and the event; the host asks the source
    for actor candidates itself.
  - `locks`: `acquire({ segmentId, names })` answers a token; `release({ segmentId, token })`.
  - `trace`: new. `append({ segmentId, entries })` as the run goes.
  - `makeTestHost` and `makeFakeParkSink` moved to `movement_engine/test_host.ts`.
  - Every call names its segment: `segmentId` is on every request but `segment.open`'s
    (`control.cancel.cancelled({ segmentId })`, `park.callbacks.calls({ segmentId, callbackId })`),
    and the host answers each for the run and team the segment was opened for, so `teamId` is gone
    from `adapters.resolve`, `park.wake`, `park.bindings` and `lookup.resolveActingUser`.
    `adapters.resolve` answers one instance per resolution (system, credential, construction args,
    rehearsal) within a segment, and refuses a segment that is not open. `makeTestHost`'s default
    `park.wake` records each wake with the segment's team.
- For embedders: the five contracts the movement core speaks are written down under
  [`docs/contracts/`](docs/contracts/README.md), each with an integer version of its own and an
  index of what this release supports. The engine host contract moved there as `host-families.md`,
  and the adapter protocol as `adapter-protocol.md`. Two of them now carry their version on the
  wire, and an unsupported version is refused, naming the contract, the version and the supported
  set:
  - The catalog snapshot carries `contractVersion` (version 1). Both readers refuse another version;
    a snapshot without one reads as version 1.
  - When the web app and the API deploy separately, deploy the web app first. A browser still
    running an older bundle has a strict catalog reader that refuses a snapshot carrying
    `contractVersion`, so its editor cannot check until the page is reloaded.
  - `segment.open` carries `hostFamiliesVersion` (version 1). Both of this repository's hosts refuse
    an open under another version, or under none, before opening anything. Breaking for an
    embedder's host: it receives the new field.
  - `lookup.resolveActingUser` answers a principal, `{ principal: { id, display? }, email? }`, in
    place of a team user `{ id, email, name? }`. `@user_id` reads the principal's id, `@user_name`
    its display, and `@user_email` the email, which only a host that has one supplies; without it
    `@user_email` reads as absent. Saved automations are unchanged: this repository's host supplies
    all three as before.
- For embedders: two conformance kits. The host kit is every distinct run of the engine's v1 and v2
  test corpora, recorded at the host boundary (input, each request and its answer, the result) and
  replayable against any engine and host; ours replay on the TypeScript engine, the Rust engine and
  over an HTTP host double. The language kit replays a checks corpus against the checker: `pnpm
  language:conformance <checks.json>`. See "Conformance kits" in
  [`docs/contracts/README.md`](docs/contracts/README.md).
- For embedders: our checks corpus is no longer a file in the repository. The pin holds each
  program's hash, not its text, so `pnpm checks:corpus` in `packages/movement-lang` harvests the
  texts from the tests and writes the corpus to `target/checks/checks.json`; replay that file. The
  corpus format, and replaying your own, are unchanged.
- For embedders: an engine host must serve `clock.now` and `ids.mint`. They are required families of
  host families version 1: the engine reads no wall clock and mints no random id of its own, and a
  host that lacks either is refused before `segment.open`, naming the missing methods. See
  [`docs/contracts/host-families.md`](docs/contracts/host-families.md).
- For adapter vendors: `pnpm adapter:conformance --url <server> --auth bearer|secret` checks a
  remote adapter server against adapter protocol 2 without a Listen-Fire stack or a database. It
  prints `PASS`, `FAIL` or `SKIP` per check and exits 1 on any `FAIL`. See "Build your first
  adapter" in [`docs/contracts/adapter-protocol.md`](docs/contracts/adapter-protocol.md).

- The movement parser is implemented in Rust and loaded as WebAssembly; the TypeScript grammar is
  removed. Browser callers await `initParser()` before parsing. Two parses differ, under every
  language version:
  - Nesting deeper than 128 levels is refused with "nesting too deep". Statements and expressions
    are bounded separately: statements count their own levels, and each expression counts its own
    from zero. It used to be accepted. Much deeper nesting would overflow the WebAssembly parser's
    stack; real automations nest a few levels.
  - An expression error naming an unrecognised character outside the Basic Multilingual Plane (an
    emoji, say) now quotes the whole character. It used to quote half of it.

- Movement-language expression lowering is Rust; the TypeScript lowering is deleted.
- The checker's catalog and type-model core is Rust, behind `catalog_query`, held to the TypeScript
  by a differential.
- Added a checker conformance corpus (`checks.json` and snapshots) that pins diagnostics across the
  checker port.
- `constructor`-style keys (`constructor`, `__proto__`) no longer lower as properties.
- Chains over 1,024 members are refused ("chain too long"). A resource limit, not a language rule,
  so no language-version conditional (same precedent as the 128 nesting limit).
- Deep nesting is refused at the limits: 128 for parse, 2,048 for JSON reads, 256 for typed catalog
  reads. Resource limits, not language rules, so no language-version conditional.
- The movement engine has a second implementation, in Rust (`crates/movement-engine`), behind
  `MOVEMENT_ENGINE` (new, optional): `ts`, the default, runs every movement on the TypeScript engine
  as before; `rust` runs on the Rust engine every run it can run whole, and the rest on TypeScript.
  Any other value fails startup. Under `rust` it runs reads of the event and of values, bindings,
  `if`, `return`, the built-ins, writes (with `unique by`, a `WHERE` on the target, off a traversed
  record, in place on one), `match`, `link`, `unlink`, `delete`, node and graph literals, traversal
  blocks of one hop (nested, bound, with `WHERE`, `ORDER BY` and `LIMIT`), `sleep` with its resume,
  and a pause at the run's cost cap, the extraction keyword (`x = extract from […] { tree }`,
  without a tier: its model calls, `through` stages, fenced children, files and resources, heads
  over what it yielded) and a plugin's plain call (of a plugin declaring a value or a record),
  walks, folds (`FIRST`, `COUNT`, `SORT`, …), `EXISTS` and `IS` tests in an expression, a record
  named twice and `ERROR(…)`, and hands a run back before any effect when it needs more (a pause or
  a cost cap inside a block stays on TypeScript, which joins a fan-out's parked iterations). The
  Rust engine decides what it runs on its own parse of the program, before it touches anything, and
  a run it hands back costs no second check. Each run logs one line naming the engine that ran it
  and why (`movement engine: engine=rust|ts run=<id> reason=<reason|admitted>`), at info under
  `rust` and at debug under `ts`, and `GET /api/v1/system/engine-stats` (the `system` scope) answers
  the process's counts since it started: runs not admitted and declined by reason, runs routed and
  run whole, and the evaluator's. Both engines park in one format, so a run parked on one resumes on
  the other. Chunk 6A moved the conformance corpora's runs whole on the Rust engine (v1 and v2) from
  117 and 139 (109 and 126 replayed) in steps: file-level declarations and plugin imports 119 and
  141, extraction and plugin calls 223 and 268 (195 and 234 replayed), folds, `EXISTS`, `IS` and a
  record named twice 289 and 352 (256 and 313); admission walking only what the fired movement
  reaches, 290 and 353 (257 and 314). Before that, 69 and 75 before traversal blocks and the record
  verbs. Each later step is counted in the burn-down entry below. Authors see no difference.
- Under `MOVEMENT_ENGINE=rust`, the Rust engine's admission walks only the movement a run fires and
  the movements it reaches, with the file's declarations and values. A helper movement nothing calls
  no longer sends its whole file to TypeScript. Admission also no longer stops at the first
  construct it does not run: a refusal names every reason it holds, and `GET
  /api/v1/system/engine-stats` gains `runs.allReasons` (runs not admitted, counted under every
  reason each holds) beside `runs.notAdmitted` (counted under the first). Which runs the Rust engine
  takes changes only by the helpers no longer walked: the corpora run one more run each whole on it.
- Under `MOVEMENT_ENGINE=rust`, the Rust engine now runs calls of the movements a program declares
  (as a statement, bound, returned, or as another call's argument; recursion refused before language
  version 3 and bounded by `MOVEMENT_MAX_CALL_DEPTH` from it, which the Rust engine reads once per
  segment where the TypeScript engine reads it per call) and the graphs a run builds: declared edges
  (`companies: <Company>`), writes, matches, position writes and links into a node's edge, block
  heads and expression reads (a field, `COUNT`, `EXISTS`) over one, traversal entries, `lazy`
  entries and `x = lazy …`, and `graph<Shape> { … }`. A source the Rust parser refuses goes on to
  the check, which fails it with its own parse error. Refusals it adds, each before anything is
  asked: `call_park` (an `await sleep` inside a called movement), `cost_cap_inside_call` (a capped
  run that could suspend inside a call) and `lazy_park` (a run that may park holding a lazy walk).
  The corpora now run 394 (v1) and 469 (v2) runs whole on it, the binding × consumer matrix's
  admitted cells included, and 312 and 379 recorded runs replay on it. Authors see no difference.
- Under `MOVEMENT_ENGINE=rust`, the Rust engine now runs records held as values, as the TypeScript
  engine reads them: a walk read as a list of records, a record passed to or returned from a
  closure, fields an object lacks read off `Object.prototype`, records compared by identity, a dict
  made text through its own `toString` or `valueOf`. It also runs `MAP`, `FILTER`, `REDUCE`,
  `GROUPBY`, `KEYBY` and `MEMBERS` whose concurrency is 1, tuple writes, writes and links rooted at
  or spreading any record, and `EXISTS` over a value. The event no longer goes to TypeScript for
  holding such a dict. Mid-run, a record handed to a host request fails the run with
  `MOVENG_UNSUPPORTED` before the request is made. The corpora now run 1006 (v1) and 1309 (v2) runs
  whole on it, and 346 and 429 recorded runs replay on it. Authors see no difference.
- Under `MOVEMENT_ENGINE=rust`, a program that could hand its host a record held as a value — inside
  a plugin's argument, a system write's field, an extraction's `from` text, a reading the Rust
  engine passes to the TypeScript one — now runs on the TypeScript engine from the start
  (`plugin_arg_record`, `write_field_record`, `extract_from_record`, `builtin_arg_record`; likewise
  `at_record_key` and `node_spread_record`), where it used to fail partway. A GROUPBY or KEYBY that
  files a record under the key `__proto__`, and event values shaped like the engine's own records,
  now read as on the TypeScript engine. A collection op's `onError: "warn"` or `"ignore"` no longer
  drops a member the Rust engine could not read; the run fails naming it. Authors see no difference.
- Under `MOVEMENT_ENGINE=rust`, a text holding half of a surrogate pair (a host's JSON can carry one
  as a `\udXXX` escape; a cut through an emoji, `SPLIT(text, "")` or `TEXT.REGEX_EXTRACT` makes one)
  is held and read as on the TypeScript engine. A plugin's, a file reader's or a model's answer
  holding one used to fail the statement, and an extraction reply holding one was asked again; an
  event holding one, `SPLIT(text, "")` of an emoji and a match through one ran on the TypeScript
  engine; a cut through an emoji (a trace's sample, a source file bounded for the prompt) dropped
  the emoji where the TypeScript engine keeps its first half. Authors see no difference.
- Under `MOVEMENT_ENGINE=rust`, the Rust engine reads date text as the TypeScript engine's `Date`
  does: V8's parser, its ISO form and its legacy one (`March 12, 2026 9:30 PM`, `12/03/2026`, `Thu,
  12 Mar 2026 09:30:00 GMT+0530`, two-digit years, zone words, comments in parentheses), NaN where
  V8 gives NaN. `DATE`, `DATETIME`, `DATE.FORMAT`, `DATE.FORMAT_ISO` and a filter's `<`/`>` between
  two texts no longer go back to TypeScript. A date-time with no offset is read in the local zone,
  which is now a run input: the shim hands the engine its process's zone
  (`Intl.DateTimeFormat().resolvedOptions().timeZone`, the zone `Date` reads in), checked against
  `Date`'s own wall clock first — under a `TZ` whose zone `Intl` cannot name as `Date` reads it
  (`GMT+3`, `UTC+3`; a `TZ` `Intl` names no zone for, such as `utc`, is read as `UTC` when `Date`
  agrees) the run and the expression stay on the TypeScript engine (`local_zone_unverified`) — and
  an embedder's run with none reads UTC (`localZone` in
  [`docs/contracts/host-families.md`](docs/contracts/host-families.md); optional, so the contract's
  version is unchanged).
- Under `MOVEMENT_ENGINE=rust`, the Rust engine retirement's burn-down (chunk 7A), as the
  conformance corpora count it. Each step's runs run whole on the Rust engine, all agreeing with
  TypeScript (v1 / v2, and v3 once its corpus arrived), with the recorded runs replayed on it (of
  443 / 542):
  - Task 1, admission walks only what the fired movement reaches and names every reason: 290 / 353
    (257 / 314 replayed).
  - Task 2, calls of declared movements and the graphs a run builds: 394 / 469 (312 / 379).
  - Task 3, records held as values and collection ops: 1,006 / 1,309 (346 / 429). These counts, and
    every count before Task 7's, include programs that only ever failed their check: the run-whole
    definition that excludes them arrived with Task 7.
  - Task 4, awaits, `parallel` and `race`, parks anywhere and every park state resumed: 1,060 /
    1,363 (392 / 475). The forward merge that brought the v3 corpus: 1,060 / 1,362 / 1,918.
  - Task 4b, data never read as an engine object; Task 4c, language version 4's four changed
    constructs; Task 5, the regex dialect, Unicode case mapping, mixed-key sorts and
    `Object.prototype` reply fields mirrored from V8 and zod; Task 5b, V8's date parser and the
    local zone as run input: the same 1,060 / 1,362 / 1,918.
  - Task 6, the rest of the burn-down (the entry above): 1,188 / 1,499 / 2,556.
  - Task 4d, a file is only what an envelope declares: 1,180 / 1,491 / 2,547 (the corpus cases that
    handed the engine a descriptor-shaped dict as a file are triaged).
  - Task 6b, admission reads the checker's types for parameters, calls and spreads: 1,174 / 1,485 /
    2,566, with 6 / 6 / 4 runs counted apart as failing mid-run by name (`MOVENG_UNSUPPORTED`), each
    a corpus case pinning that same failure on both engines. Its fix round's commit subject says
    "text coercions are values", which is not what it did: `MULTI(co)` written into a field
    (`write_field_record`) or handed to a value parameter (`call_arg_record`) stays refused.
  - Task 7, the counts made honest. A Rust-routed program is now checked before its segment opens,
    as the TypeScript route checks it, so a program that fails its check makes no host request on
    either engine and never reaches the Rust engine; such runs used to count as run whole. Of 1,193
    / 1,514 / 2,662 runs attempted, 1,023 / 1,251 / 2,152 run whole; 12 / 21 / 86 are refused at
    admission by name, 6 / 6 / 4 fail by name, 0 / 0 / 3 are declined, and 152 / 236 / 417 fail
    their check before a segment opens. The recorded runs replay 430 / 519, every run the Rust
    engine ran to an ending judged by its verdict. Nothing to set.
- CI's size warning for the API's WebAssembly artifact (`movement.wasm`) moves from 800 KiB to 1 MiB
  gzipped, and its failure line from 1 MiB to 1.5 MiB: it is 963 KiB (986,091 bytes) as chunk 7A
  ends, the readings of records held as values having first taken it past the old line. The
  browser's artifact is unchanged. It now crosses the 1 MiB warning at 1,171,349 bytes, still under
  the failure line: a paused run's closures, walks and local shapes are rebuilt on resume from the
  syntax tree saved with the pause rather than looked up by position, and reading that tree back
  takes about 100 KB. The Rust checker now ships inside it too (a run on the Rust engine is checked
  by it), which takes it to 1,494,633 bytes, still under the failure line.
- The browser now loads the parser's own WebAssembly artifact (`movement_parser.wasm`, 325 KB
  gzipped, a little over the earlier 323 KB because the parser reads text in the engine's in-band
  form, so a U+FDD0 or a lone surrogate half in a source crosses it exactly), not the API's
  (`movement.wasm`, parser and engine, 711 KB gzipped). The API artifact's size warning in CI moves
  from 600 KiB to 800 KiB gzipped (it still fails at 1 MiB): the Rust engine's traversal blocks,
  record verbs and wake-driven executor took it past the old line, and extraction, the next slice,
  adds more.
- A second deployment shape for automations' background work, push-tick (`deploy/SELF_HOSTING.md`,
  "Deployment shapes"). In `AUTOMATIONS_DRAIN_MODE=external`, `AUTOMATIONS_TICK_URLS` and
  `AUTOMATIONS_TICK_KEY` (new, optional, set together or not at all; half the pair fails boot) make
  each enqueue POST a drain tick to every URL, so a door's work starts without waiting for the
  scheduled tick. `node build/scripts/drain_once.js` (new) drains until idle and exits, for a
  scheduled job with no HTTP. Nothing changes for a deployment that sets none of them.
- On every language version, a binding, function or closure whose inferred type has more than
  10,000 distinct parts is refused (`MOV_TYPE_TOO_LARGE`); split the value into named parts or
  declare its shape. Why: a chain of closures, each returning a map of the last one's value, made
  saving an automation take minutes. The checker is now linear in a type's distinct parts, and this
  limit bounds what one program can cost to check. It is a safety limit, not a language rule: no
  program that reaches it ever checked in reasonable time.
- From language version 5, a dotted call of a function that is no built-in (`o.nope()`, `box.g()`) is
  `MOV_FUNCTION_UNKNOWN`. The engine runs `o.f(…)` as `f` in `o`'s scope, and outside a write field
  there was never such a function: the run always failed where it reached the call. Versions 1–4
  are unchanged, as are a built-in in a record's scope (`o.UPPER(name)`) and a write field's own function.
- The engine's unsupported-construct scan reads a movement as the language version it is pinned
  to, so a form version 5 reads differently is scanned as what it means under the pin.
- A closure written in a movement body holds the scope it was written in by reference, as a
  JavaScript closure does (and a file-level closure already did), rather than a copy of it. A wait
  writes each scope once and each closure as its code and the scope's number, so a parked state
  grows by a few hundred bytes per closure: 14 unused closures in one body park at 8 KB, where
  each copied every earlier one and the state doubled per closure (15 MB). Every language version,
  and a run parked before this resumes with its copies as it did. A parked run now sees what an
  unparked run sees: under version 4 and later, a `MAP` member that parks and returns closures
  which write an outer handle, run by `parallel`, ends with the handle all of them wrote (the outer
  read `"v2"`, as unparked), where it split the handle across the park and the outer read a stale
  `"one"`.
- A named function's declared return no longer hides what its body may hand back: under language
  versions 3 and 4, `function f(): <text> { return COALESCE(org, "x") }` is a call whose use in a
  graph entry, a spread, a written field or a plugin argument is refused at the use, as a closure's
  call is (a use that reaches data cannot hold a record, on every version). A call back into a
  function from its own body (declared recursion) carries nothing for that edge, so recursion is
  no call cycle. The declaration itself is refused only from version 5.
- Security: a Mailgun inbound attachment is fetched with the deployment's key only from an https
  storage URL under `MAILGUN_SENDING_DOMAIN` (`/v3/domains/<domain>/…` on a `mailgun.net` host);
  any other Mailgun URL is refused. Inbound-only deployments must now set `MAILGUN_SENDING_DOMAIN`
  to the domain of their route.
- Moving an automation up to language version 4 now warns (`MOV_HANDLE_READ_FOUND`, a move-up
  warning) on a read of a write handle's `url`. Under version 4 it reads the found record's url,
  where versions 1 to 3 read the link the write returned (null when the update returned none).
  The handle's own result-shape fields other than `url` (today only `externalId`) are exempt.
- A field or child node named `__proto__` in a node declaration or an extraction is refused
  (`MOV_SHAPE_FIELD_PROTO`), and so is a binding, parameter or alias named `__proto__`
  (`MOV_NAME_PROTO`), on every language version. Both used to validate but misbehaved at run time,
  because JavaScript reads that key as an object's prototype: the extracted record never held the
  field, a closure's parameter read as `{}`, and a parked binding was dropped so its resume
  failed. A bug fix, not a language version: an automation using one now fails its check; rename
  it.
- A map spread into a graph (`held = { k: r }` then `graph { ...held }`) that holds a record under
  any key, at any depth or in one arm of an operator, is refused where it is written
  (`MOV_GRAPH_SPREAD_RECORD`, with the path), on every language version. It used to validate from
  version 2 and fail the run at the spread. A bug fix, not a language version: write a field off
  the record, or write the record into the graph as an entry of its own (`k: r`). An unshaped
  spread whose keys nothing names (version 1's map literals) is refused as untyped alone; the
  record's refusal comes with the shape it asks for.
- A graph entry that is not one record or a list of them but may hold a record
  (`graph { a: COALESCE(r, "x") }`, an `IF` arm) is refused where it is written
  (`MOV_GRAPH_ENTRY_RECORD`, with the path), on every language version, on the same terms as a
  spread: it used to validate and the run stored the record as a field. `a: r` (an edge holding
  the record) is untouched.
- A call's value holds what any of the function's returns may hold, so a record or file a return
  hands back through `COALESCE`, `IF` or `MULTI` (`f = () => COALESCE(org, "x")`, or returns that
  disagree) is refused where the call's value goes, as the bound conditional is: a graph entry
  (`name: f()`), a spread, a written field, a plugin argument, an extraction input, a `MAP` or
  `REDUCE` over it. A named function's bound call on every version; a closure's call (and any call
  inside an expression) from version 3, where they run. It used to validate, and the engine handed
  its own record object onward. A bug fix, not a language version: return a field off the record.
  A declared return type that does not take what a return may hold (`(): <text> => COALESCE(org,
  "x")`) is `MOV_RETURN_TYPE` at the declaration from **version 5 (Dancing Wren)**: it ran on
  versions 3 and 4 while the call was unused or only compared, so there the declaration is clean
  and the call carries what the body may hold, refused where it reaches data.
- A `parallel` or `race` receipt holds what its arms return, as `[a(), b()]` does, so a record an
  arm hands back (a write handle, a found record) is refused where the receipt or a slot of it
  (`AT(r, 0)`) is written into a field, a graph entry, a plugin argument or an extraction input:
  inline closure arms, named closure arms and named movement arms alike, on every language
  version. It used to validate, and the engine wrote its own handle object into the field
  (`{"kind":"handle",…}`). A bug fix, not a language version: return a field off the record. A
  literal index reads its own slot (`AT(r, 1)` of a text arm is written; `graph { a: AT(r, 0) }` is
  an edge, as over `[a, "x"]`). Arms that return values leave the receipt plain data. A receipt
  whose every slot is a record is an edge list at a graph entry (`graph { a: r }`), as
  `graph { a: [made(), made()] }` is; one that mixes a record with a value stays refused, and the
  message offers the record slot (`a: AT(r, 0)`). A record slot of a parallel/race receipt written
  as a graph entry (`graph { a: AT(r, 0) }`, or `h = AT(r, 0)` then `graph { a: h }`) was stored as
  the engine's own object; it is now an edge to that record (both engines), on every version, as a
  bug fix under the no-record-inside-data rule, not a version change. On version 1, which does not
  type a call's value (the documented B4 gap), a receipt is stricter than the list literal
  `[made(), made()]`: it is refused where the literal is accepted, because accepting it leaks.
  Arms known where they are written are typed too: a name bound to a list of functions
  (`arms = [made, label]`), or to a `MAP` whose closure returns a closure
  (`MAP(xs, (n) => () => made())`), type the receipt by what those return. Arms known only at run
  time (a `FILTER` or concatenation of such lists, a list passed in or returned by a call) stay
  untyped, so a checked program can still hand a record through them.
- A union whose every member is a record (`COALESCE(a, b)` of two records, or a function returning
  one of two) is one record for the graph entry: `a: r` over it is an edge, as it is over one
  record, on every version. It was refused as a field holding a record. A union that mixes a record
  with a value is still refused.
- A closure's or function's returns are flattened and deduplicated, and the kinds of engine object
  a type holds are remembered per type, so a chain or fan of calls checks in linear time.
- A plugin argument the plugin declares a value type for (text, a file, …) takes no record or file
  that type does not hold, on every language version (`MOV_CALL_ARG_TYPE`, with the path): a file
  handed to a text argument (`tag(label: f)`, or one arm of a `COALESCE`), a file or record under a
  key or in a list of the value (`tag(label: { a: f })`, `ocr(doc: { a: f })`). Each used to
  validate, and the plugin was handed the engine's own description of the file or record. A bug
  fix, not a language version: pass the file's text (`READ(f)`), a field of the record, or the
  file itself to an argument that takes a file.
- A run's result (and the run records and views built from it) never carries a write record's
  `old` member (it only exists under language version 4), the engine's own handle for the record as
  found (its instance, adapter slug, credential name and full schema). `-[:@old]->` still reads it
  during the run.
- Redis is optional. The API connects to Redis only when `MESSAGE_QUEUE_REDIS_HOSTNAME` is set
  (the port still defaults to 6379); unset, nothing ever tries to connect, in every environment.
  Without it the runaway-loop guard counts in each API process's memory (exact for one instance;
  several instances each count only their own firings), the icon cache is off, and in-flight MCP
  OAuth state is not shared between instances. The bundled composition and the Render blueprint
  still name their Redis. The `localhost` default the API used outside production moved into the
  dev loop, which exports it for the Redis container it runs.

### Fixed

- A hop's alias read under 5 (`c.name` in `-[c:company WHERE c.name == "Acme"]->`) works over
  records the run already holds: an extraction's entities, nested ones too, a `node { … }` or
  `graph { … }` literal's entries and the records written onto a local node. Before, both engines
  failed the run with "edge-property reads outside a traversal WHERE", so these programs had no
  runnable version 5 spelling. A bare name there is the variable it names, as everywhere under 5.
- A hop's WHERE over an extraction's entities runs in a block head and an expression
  (`deals-[c:company WHERE …]-> { … }`, `Text.join(deals-[c:company WHERE …]->.name, ", ")`), on
  every language version. Before, only `exists` ran it; the others failed the run.
- `MOVEMENT_ENGINE=rust`: a file bound to a name such as `fields`, `body`, `head`, `position`, `op`,
  `mapping`, `closure`, `params`, `origin` or `handle` is a file again after a park and resume
  (before, it came back as a dict and `READ` of it failed). The host now finds a parked state's
  files by the park's structure, never by a member's name, so data shaped like a file (a JSON field,
  an adapter's answer) is never revived as one, whatever key it sits under.
- A graph literal spreading the event (`graph { ...msg }`) or a member of a record (`graph<S> {
  ...co.meta }`, `...msg.meta`) passed its check and then failed every run (MOVENG_UNSUPPORTED for
  the event, MOVENG_RUNTIME for a record's member). The event is now copied as any record is, and a
  record's member reads its field, on both engines.
- `MOVEMENT_ENGINE=rust` runs more automations whole instead of handing them to the TypeScript
  engine: a `match` over a tuple of paths, `IS <Declaration>` of a graph literal holding a system's
  records, a graph spread of the event or of a record's member, `refresh`, and a function (a
  library's too) returning its closure's call. Nothing to set.
- `MOVEMENT_ENGINE=rust` parks and resumes as the TypeScript engine now does: one write handle two
  names hold is written once and comes back as one, a library's node declaration or function is
  found again in its library, and a closure bound at a file's top level is in scope in that file's
  functions and parks by name. A state either engine parks resumes on the other.
- `IS <Declaration>` against a declaration a library writes, of a system's record, failed on
  `MOVEMENT_ENGINE=rust` naming the declaration as unknown; it now compares as on the TypeScript
  engine.
- An extraction's `through` stage naming a priced plugin imported under another name (`import {
  fetch_url as fetch } from plugins`, then `through [fetch(url: …)]`) escaped the run's cost cap:
  the engine looked the plugin up by the name the stage wrote, found no plugin of that name, and
  invoked it as unpriced, under that name. It is now looked up and invoked by the name it is
  registered under, so a run that has spent its cap stops before the plugin starts, and the plugin
  is fed the arguments it declares (its required and extraction-fed ones). A plain call (`page =
  fetch(url: …)`) was already priced by its registered name.
- A run parking on an await could miss a wake that arrived while it parked, and then wait forever.
  The park now writes the parked run before the correlation that points at it, so a wake in between
  finds both or neither. When the re-check after parking itself fails (the remote is down), the run
  stays parked without a wake and the failure is logged with the await's key; the adapter's own wake
  covers later landings.
- Engine: the interpretability scan honours the run's language pin. The save-time check of which
  constructs the engine can run now reads an automation under its pinned language version, not the
  current one, so it reports for a version 1 or 2 automation what the engine would refuse under that
  version. For example, a call to a function written in another letter case reaches the function
  only from version 3: under version 1 or 2 the check now reports it as an unsupported function
  call. The demand scan (which systems' schemas a run's check is given) also reads an automation
  under its pin, including a version 1 or 2 collection operation (`MAP`, `FILTER`, `REDUCE`, …),
  which demands what it read before.
- For embedders: the Rust engine's `eval_expression` refuses an envelope with no `languageVersion`,
  naming it. It used to read a missing version as the oldest behaviour. Pass the movement's pin.
- For embedders: `trace.append` now requires `wire: true`, with its entries on the eval wire. The
  Rust engine now also asks `ids.mint`, `llm.client.call`, `llm.transforms.invoke`,
  `files.resolveFileText` and `log.write`.
- `write v { … }`, where `v` is an `IF` or a `COALESCE` of two records with no one type, no longer
  reports the checker's own internal error (`MOV_INTERNAL_UNTYPED_BINDING`) on any language version.
  `v` is read as what it may hold, as `delete` and a graph entry read it: records alone are one
  record; one that may be absent, or a value among them, is `MOV_WRITE_POSITION_NOT_RECORD`.
  A write in place to one of several records (`write who { … }`) is held to every member on every
  version, so a field one member lacks is `MOV_WRITE_UNKNOWN_FIELD` and every write check applies to
  each.
- A run that names a credential for a remote adapter (`x(credentials: X)`) now fails when it is not
  the credential the adapter was installed with, saying the remote install serves only its own. It
  used to be ignored: two accounts on one remote adapter silently reached the install's account, so
  writes landed in the wrong workspace. Naming the install's own credential, or none, is unchanged.
  Per-run credentials for remote adapters are still to come.
- A `parallel` or `race` arm that names a closure written in the movement body (`f = () => { … }`
  then `parallel([f, g])` or `race([f, g])`) and waits inside it resumes. It used to fail "resume:
  no body for arm 0", because the resume looked an arm's name up only as a movement. It now finds
  the closure by its name in the scope around the combinator, as the run did, and its arm resumes
  with the scope it brought in. Every language version; a parked state is unchanged. `MOVEMENT_ENGINE=rust` resumes it the same way, and a scope cycle
  (a closure whose scope reaches back to itself) settles there as on the TypeScript engine.
- A movement that holds a written record (or a built node) and then waits inside a function it
  calls resumes again. Since the previous fix below, resuming it failed "the parked state refers to
  write handle(s) #0 that it never wrote", because the resume read the movement's own names from
  a copy that only pointed at the record. The resume now finds each record wherever the parked
  state wrote it. Every language version; a parked state written before is unchanged and resumes.
  `MOVEMENT_ENGINE=rust` resumes it the same way, and also resumes one whose name matches a part of
  the parked state's own layout (a record named `body`, `position` or `fields`, say).
- `MOVEMENT_ENGINE=rust` reads a `parallel` / `race` receipt's record slot as the TypeScript engine
  does (the record from language version 5, null before), and runs whole a value that may be a
  record or a value handed to a record parameter under versions 1 to 4 (`position_arg_record` no
  longer appears for it), ending as the TypeScript engine does.
- Two names for one written record stay one across a wait (`b = a`, `b = write a { … }`, or a
  closure that captured it). After resuming, an in-place `write a { … }` or `refresh a` used to
  leave `b` reading the record as it was before the wait; it now reads what `a` does, as a run that
  never waits always did. Every language version: a wait is not part of the language, so what a
  name reads must not depend on it. The same holds for the names a `parallel` / `race` arm or a
  fan-out iteration leaves when it finishes after a wait, and for a node held under two names
  there. A parked state that holds each record once is unchanged.
- A library's closure that waited before testing `x IS <Decl>` against the library's own
  declaration now resumes. The resume looked the declaration up in the root program, so it failed
  "cannot re-resolve code ref", or used the root's declaration of the same name. A parked node
  declaration or function now says which library it belongs to, and is found again there. Every
  language version: the run before the wait already read the library's, so nothing else changes.
  A run that was already waiting when this shipped resumes as before, since its parked state
  does not say which library: one whose library declaration is shadowed by a same-named
  declaration in the root program still reads the root's.
- A closure bound at a file's top level (`f = (n: <number>) => …`), in a library or the root
  program, is now in scope inside that file's functions. The run used to fail "'f' is not in
  scope". It holds its file's scope by reference, as a JavaScript closure holds its module's, so
  it also sees the file's later closures (`f = (n) => g(n) + 1` before `g = …`), and a wait
  stores it by name, so a parked state stays small however many a file declares. Every language
  version from 3, where a closure became callable; it always failed before, so nothing that ran
  changes.
- A record passed to a function another file exports is no longer refused when that file constructs
  the same system ("expects inbox.message, but this argument is inbox.message"). A system is its
  address (the adapter, the credential and the values of literal construction arguments), not
  the name a file binds it to, so two names, in one file or two, for the same system hold the
  same records; a different credential or literal is still a different system, and the refusal
  says which differs. A construction with an argument that is not a literal (`base: b`) stays a
  system of its own. Every language version.
- A Redis outage no longer stalls automations. The loop guard is meant to step aside when Redis is
  unreachable, but a dead Redis used to hang every trigger dispatch indefinitely. Connecting to
  Redis now gives up within seconds, and the guard lets runs through unchecked, pausing its
  counting for five seconds at a time until Redis is back.
- A file whose extracted text contains NUL characters (a PDF with glyphs its font map has no name
  for) no longer fails the run. The text is stored with each NUL replaced by a space, and a failure
  to store the extracted text as provenance is logged rather than failing the run.

### Security

- The Rust engine never takes data an automation reads (a webhook body, an adapter's answer, an
  answer to a question, a callback's fired values, a plugin's output) for one of the engine's own
  objects, whatever keys it carries. Before, a dict whose `kind` named an engine object (`lazyWalk`,
  `closure`, `instance`, `toString`, …) was read as that object, so a webhook body could make the
  run walk a system, or run expression text the body carried. Now such a dict is a plain dict on the
  Rust engine: its `kind` reads as text and a hop off it is refused as a hop off any value is. The
  TypeScript engine has the same fix (the entry below), so a run the Rust engine refuses at
  admission and hands to the TypeScript engine reads such data as data too. Not a language version:
  no construct's meaning changes, and a saved automation runs as it did unless its data impersonated
  an engine object.

- A file is read only where the envelope carrying it declares one, on both engines. Before, any
  value spelling a file's descriptor (`{ "__brand": "FileRef", "source": { … } }`) — a webhook
  body's field, a field answer, a knowledge-graph property, a remote adapter's answer anywhere in it
  — was taken for a live file: `READ`, `extract from [ … ]`, a plugin's fetched record and a write's
  file field read the bytes it named, which could be another team's stored document or any
  connection's file. Now the engine makes a file only at a field a system's schema types `file`, a
  resource's `fileRef`, a field a plugin's output declares a file, `FILE()`'s answer, and a parked
  file the park says is one. The same shape anywhere else is plain data: its keys read and print
  (`TEXT.SERIALISE`), an extraction reads it as its JSON text, `READ` refuses it. No automation
  changes, and there is no new language version.
  - A remote adapter's file is read only at a field its `describe` declares `kind: "file"` (or a
    resource's `fileRef`); the conformance CLI's new `files-declared` check names a field that
    answers one undeclared. File refs sent to a remote adapter (a write, a position's resources and
    evidence) no longer name Listen-Fire's credential or construction args.
  - A callback's `file` parameter is the calling system's handle, and stays data.
  - A run parked before this release that held a file in a value or a record's field resumes holding
    its descriptor as data (`READ` of it fails, naming it); a resource's file still revives as a
    file.
- Every file's bytes are read only for the team the run belongs to. A stored document is read only
  when it is the team's (`FILE()` artifacts and a manual run's uploaded files are now stored under a
  per-team key prefix; a plugin's stored document is the team's by its document row); the store
  reads a key only from a URI of its own bucket with no empty, `.` or `..` segment. A connected
  system's file is read only through the instance the run itself holds for that system, never one
  the file names. A file whose handle is a URL (email, WhatsApp) is fetched only from where its
  system's configuration says it issued it: the email provider's own storage; WhatsApp's configured
  Twilio account's media (none when `TWILIO_ACCOUNT_SID` is unset) or a URL this deployment exposed.
  A file written into text — a field, a prompt, a trace — is only its name, type, size and handle;
  its source, credential and URL are never written, and reading them off a file gives nothing.
  Anything else fails the run with `FileOutsideTeamError` (`FILE_OUTSIDE_TEAM`), never an empty
  read, and nothing is fetched. Operators: a `FILE()` artifact or a manual run's file stored before
  this release, still held by a parked run, is no longer readable by it.

### Changes to what a saved automation does (every language version)

- A field or child node named `__proto__`, in a node declaration or an extraction, is refused
  (`MOV_SHAPE_FIELD_PROTO`). It used to validate, but the extracted record never held the field:
  JavaScript set the record's prototype from the model's answer instead. A bug fix, not a language
  version: an automation declaring one now fails its check on every version; rename the field.
- A binding, a parameter or an alias named `__proto__` is refused (`MOV_NAME_PROTO`). The engine
  keeps a scope's names as an object's keys, and JavaScript reads that key as the object's
  prototype: a closure's parameter so named read as `{}`, and a parked binding so named was dropped,
  failing its resume. A bug fix, not a language version: rename it.
- A record plugin's answer whose data holds an own `__proto__` key (as JSON text makes one) keeps it
  as a key on both engines. Before, the TypeScript engine lost it: preparing the answer assigned
  each key, which made it the answer's prototype. Merging the data into the record still assigns, as
  JavaScript's `Object.assign` does, so the key becomes the record's prototype and a field read goes
  through it.
- A prototype a record plugin's data gives its record does not survive a park, on either engine: the
  parked record holds its own fields only.

### ev1-protocol

- Adapter protocol 2 gains module declarations, without a version bump: a manifest may declare
  `credentials` (`static` or `oauth2`, with its authorize and token URLs), `inbound` (the door's
  provider key, a signature scheme and the headers carrying it), `poll` and `periodic`. A request
  may carry the install's resolved `credential`, and a response (success or failure) a
  `credentialUpdate`. Three optional methods: `poll`, `refreshCredential` and `runPeriodic`. A
  declaration without its method, or a method without its declaration, refuses the manifest. An
  older server declares none of it and is unchanged; nothing in the host acts on it yet.

### ev1-public

- Contributors: the engine package now has public entries under `packages/movement-engine/public/` (the engine, host, run host, adapter, catalog, inbound, models, files, log, testing), and `code:type-check` in apps/api runs an engine boundary guard that fails if the API imports more engine internals than the recorded baseline. No change to a deployment.

### ev1-golden

- A golden corpus now records how every inbound door answers today (webhook-sync per provider, the
  remote adapter push doors, the shared Telegram bot, both Slack app doors, WhatsApp, Resend mail,
  `/api/cb`, `/api/asks`, the valuations webhook routes), with the callback URL of every provider key
  and every mount path. No behaviour changes; it is the baseline the shared inbound core must match.

### ev1-judge

- The entity identity judge (which candidate record is the one being written) moved into the engine package with its prompts as files; the hosted platform wires it to its model and Jev clients and decides exactly as before (replayed against recorded cases).

### ev1-filetext

- Reading a file's text (PDF text layer then OCR, decks, spreadsheets, CSV, audio) moved into its own
  package, `packages/file-text`. OCR, transcription, the spreadsheet model call, the byte source and
  the logger are passed in, so a shell without the hosted product can read files. The text read from
  the same files is unchanged.

### ev1-providers

- The model providers (OpenAI, Gemini, Claude on Vertex, Anthropic) and the embedding, image and
  transcription callers moved into a new `model-providers` package. Vendor SDKs load on first use,
  and the package reads no process environment; the hosted API passes its own. No behaviour change.

### ev1-pricing

- Model prices are data: `packages/movement-engine/lib/models/prices.json`, read through `pricing.ts`. The hosted product's costs are unchanged to the microdollar.
- `lf` now prices its model calls from the same table and charges them to the run, so a run's cost cap sees them.
- The extraction output budget is a host input (`outputBudget`) rather than an environment read inside the engine; the hosted product still reads `EXTRACTION_OUTPUT_BUDGET`.

### ev1-callbacks

- `lf` takes callbacks: a run's `callback(…)` is called at `lf serve`'s `POST /api/cb/<id>` (its
  `url`) or with `lf call <id> --body <values.json>`. The values are checked against the callback's
  parameters; the body runs once, then the run's `await cb-[:Called]->` resumes. A callback closes
  when its run ends, however it ends.
- `lf.yaml` takes `publicUrl`: where this lf is reached from outside. A callback's `url` is under it
  (else under where `lf serve` listens).
- `lf cancel <run> [--reason <text>]`: a parked run is settled failed with the reason, its
  callbacks closed. A run another lf process is stepping stops at its next statement.
- The hosted product's callbacks are unchanged (same table, ids, links and answers); their store now
  serves the run host core's callback family, which lf's SQLite store serves too.

### ev1-lfhost

- `lf-host`, a new Rust binary (`crates/lf-host`), is the first slice of the one-binary `lf`. It reads
  the same project (`lf.yaml`, the externals, the secrets) and `lf-host check` prints exactly what
  `lf check` prints: it starts the externals, builds the same catalog byte for byte, and runs the Rust
  checker natively. Nothing else of `lf` is in it yet; the TypeScript `lf` is unchanged and still
  the one to use.
- The run host's state can now live in a Rust SQLite store with the TypeScript lf's schema. The run
  host's contract suite drives it over a stdio JSON-RPC bridge (`lf-host --contract-store`) and it
  passes every case (30 of 30).
- `lf check` reports a file that does not parse at the column the parser names. It reported column 1
  for every such file.

### ev2-cbhost

- The hosted product now runs a fired callback's body with the same body runner lf uses (the run
  host's core). Webhook URLs, callback ids, door answers, database rows and the `fire_callback`
  work kind are unchanged, so callbacks already queued still run.

### ev2-plugins

- The bundled plugins' specs are data in the engine package (`movement-engine/public/plugins`): each
  one's parameters, declared output and effects, and whether it is priced. The hosted catalog reads
  them from there; the product keeps only each plugin's implementation and its catalogue page text.
  What the checkers see is unchanged (held against a recording taken before the move).

### ev2-secrets

- One secrets family for every host: resolve a credential, write it back at the version it was read
  at (a write against a newer version is refused), and refresh it at most once at a time, across
  processes too. The host refreshes an `oauth2` credential itself with the standard refresh-token
  grant at the token URL the module declares.
- The platform's connected credentials: the Dropbox refresh, and the Google and Gmail token
  rotations, now write back through it. Two workers that find the same expired Dropbox token now
  make one token call; before, both refreshed. The stored encryption and each payload's shape are
  unchanged, so existing connections read and write as before.
- `lf`: a refreshed token is written back under a lock file beside the secrets file, so `lf serve`
  and an `lf run` beside it spend a refresh token once. A credential from the environment is still
  used for the run only, with one warning.
- Adapter protocol 2, within version 2: a module whose manifest declares a credential is sent the
  install's credential on every call (only the fields it declares, only over HTTPS or loopback),
  and its `credentialUpdate` is written back, from a failed call too. An update naming a field the
  module does not declare is refused. In `lf` today; hosted installs do not store declarations yet.

### ev2-inbound

- Every inbound webhook now goes through one shared inbound core in the engine package (signature
  schemes, the capture-queue-ack pipeline, the emit and wake push doors, and an HTTP contract suite),
  so `lf` can serve the same doors next. Webhook URLs, signature headers and keys are unchanged for
  every provider.
- Fixed: a built-in provider's delivery is no longer refused 401 because an `x-listen-fire-signature`
  header beside its own good signature was wrong. That header now verifies remote installs only.
- Fixed: a webhook delivery whose receipt could not be queued was acked 200 and the receipt never
  ran. It now answers 500, so the provider retries and the stored receipt is queued again.
- Fixed: a webhook body over 100 KB is answered 413 with `{"error":"payload_too_large"}`, the doors'
  JSON error shape, instead of an HTML page.

### ev2-lfengine

- `lf-host run --event <file> [--dry-run]`, `lf-host resume [<run>]` and `lf-host runs` run movements.
  The Rust engine is linked into the binary and driven natively, not through WASM. A sleep or an await
  parks into the same SQLite state file the TypeScript `lf` writes, and either binary resumes it.
- Externals are processes reached over adapter protocol 2. Every answer is held to the protocol's
  schemas, files cross as URLs, and the per-run call ceiling and dry-run capture behave as in `lf`.
- On the example project, its fixtures and the reference fake CRM, both binaries print the same lines
  and leave the same state file and the same writes in the external.
- Not in `lf-host` yet: `serve` and the inbound doors, callbacks, `cancel`, model calls, credential
  refresh, and `run --webhook`. The TypeScript `lf` is unchanged and still has them all.

### ev3-oauthfake

- The dev loop has a fake OAuth2 provider in fake-channels (`/oauth`): authorize, token for the authorization_code and refresh_token grants with rotating refresh tokens, a protected endpoint, and injectable expiry and failures.
- With `MOCK_OUTPUT_ADAPTERS=true` the Dropbox auth client signs in and refreshes against it, and the fake Dropbox refuses access tokens the provider has expired.
- `pnpm dev:oauth setup`, `pnpm dev:inject oauth-expire|oauth-config` and `pnpm dev:inspect oauth` drive and read it; documented in `docs/dev-loop.md`.

### ev3-otherdoors

- The mail doors (Resend, Mailgun inbound, Mailgun events) and the shared Slack app and Telegram bot doors now run on the inbound core. Every path, header and signature is unchanged; the golden corpus gained 21 Mailgun cases and passes unchanged except the fixes below.
- Fixed: emit and wake bodies over 1 MB answer `{"error":"payload_too_large"}` with 413, like the webhook door (they answered express's HTML page).
- Fixed: a Mailgun event whose signature is the wrong length, or missing, answers 406 (it answered a 500 that Mailgun would retry).

### ev3-connect

- `lf connect <credential>` connects an OAuth credential the way its external's manifest declares
  it. lf prints the provider's sign-in URL and opens it, takes the redirect on a loopback port
  (`--redirect-port N` for a provider that wants an exact redirect URI, `--no-browser` to only
  print the URL), exchanges the code, and writes the tokens into the secrets file. The secrets
  entry must already name its external and your app's `client_id` (and `client_secret`); those
  and every other field are kept.
- One connect flow in the engine package, driven by the declaration (authorize and token URLs,
  scopes, where the client authenticates, PKCE, extra authorize parameters). The platform's
  Attio, Airtable, Dropbox, Google and Gmail sign-ins now run on it. Their callback URLs, the
  parameters of each authorize URL and code exchange, the 15 minute single-use state, and the
  stored credential shapes are unchanged, so existing connections and registered redirect URIs
  keep working. Slack keeps its own installer flow.

### ev3-lfdoors

- `lf serve` takes deliveries at `/api/public/webhook-sync/<provider>/<install>`, the same door the hosted
  product serves, on the shared inbound core. `/hooks/<external>/<install>` keeps working as lf's older
  name for it and still answers `202 { runs }` with the runs it started. The webhook-sync door queues
  events and answers `{ ok, eventsProcessed }`.
- An external that declares `inbound` in its manifest has its deliveries verified by the declared scheme.
  The secret is the install's `webhook_secret` field, or the field `webhook.secretField` in
  `lf-external.yaml` names. An external with only the `webhook:` block verifies as before.
- A signed delivery with a missing, empty or placeholder secret is refused, whatever the scheme.
- The push doors (`emit`, `wake`) and `lf run --webhook` run on the same core. A pull cursor an external
  returns from `preprocessInbound` is now kept in lf's state and handed back on the next delivery.
- A delivery with an unreadable body now answers 500 (it was 400), and a refusal now carries a code
  (`signature_invalid`, `unknown_provider`, `subscription_not_found`) in place of a sentence.

### ev3-kit

- A built-in integration can now be a module: written once with the module kit
  (`packages/module-kit`, `defineModule`), loaded in process by the platform and served as a
  protocol-2 process by `serve-module` everywhere else. A module reaches no part of the hosted
  product, no database and no recording layer; a check in each module's type-check holds that.
- Dealroom is the first: `@lf/dealroom` (`modules/dealroom`). Nothing changes for a team using it:
  the same requests, the same answers and the same polled events, held by a recording of the old
  adapter replayed against the module both ways. Switching back is one line (`BUILTIN_MODULES`).
- Plugins are modules too. A plugin module declares its plugins as one package, imported by tag
  (``import { `@lf/web` as web } from plugins``) and called through the protocol's new
  `invokePlugin`. The six bundled plugins are still the platform's own for now.
- `lf`: an `lf-external.yaml` may name a `module` instead of a command or a URL, and a plugin
  external is now served (its plugins checked and called). `lf-host` does the same, except a module
  that needs a declared credential, which it checks but cannot run yet.
- Adapter protocol 2 (no version bump): a manifest may declare `plugins`, paired with
  `invokePlugin`; the install manifest file keeps a module's declarations. When a module declares a
  signed inbound, the host refuses a delivery with a missing, blank or placeholder key, or a bad
  signature, whatever the scheme. Built-in doors keep their current behaviour until they move.

### ev4-lfcreds

- lf's secrets file is no longer edited by hand. `lf connect <module>` sets a module up once: it
  installs it if needed (a module package the project has, or a separately-run module at its
  server URL), then asks for its install's secrets — the server secret, the webhook secret
  (generated on enter), and your OAuth app's client id and secret with the loopback port it
  registered — and prints the redirect URIs to register. It never asks for a user's credential.
  `lf connect` with no module lists the modules it knows and whether each is set up.
- `lf credential add --module <module> [name]` creates a named user credential bound to that
  module and the credential its manifest declares (`--credential <declared>` when it declares
  several): it signs in at the provider for an OAuth 2 one, through a loopback redirect (default),
  `--headless` (print the sign-in URL, paste back the URL the browser was sent to), or `--public`
  (through `lf serve` at lf.yaml's `publicUrl`, at `/oauth/callback`); a static one's fields are
  asked for. `lf credential update <name>` signs in again (`--no-reauthorize` to only edit
  fields), `lf credential delete <name>`, `lf credential list` (never a value). The OAuth app
  stays with the install and is not copied into a user's credential.
- Each entry records what it is for: `module:` alone is a module's install, `module:` +
  `credential:` a user credential. An entry written by hand (`external:`) reads as before; `lf
  credential update` records its binding and keeps every field and its name, so webhook URLs
  naming it keep working. Writes go through the secrets file's lock, plain or SOPS (`sops set` /
  `sops unset`, never decrypted onto disk); a credential with fields from the environment is
  refused, since lf cannot write the environment.
- `lf connect <credential>` (wave 3) is replaced by `lf credential update <credential>`.

### lfr-secrets

- The Rust `lf-host` refreshes credentials. Before, it refused a call whose OAuth token was about
  to expire. Now it refreshes the token, as the TypeScript `lf` does:
  - when the token expires within 30 s, and once more when a call answers `unauthorized`;
  - from a module's declared `oauth2` credential (the standard grant at the declared token URL), or
    by the module's own `refreshCredential`, or by lf's `refresh_token` + `token_url` convention;
  - written back to where the fields came from: the plain secrets file in place (comments and order
    kept), a SOPS file through `sops set`, and for the environment, this run only, with one warning.
- One refresh at a time per credential. Within a process the callers share one refresh. Across
  processes they take the lock file beside the secrets file, the same lock the TypeScript `lf`
  takes, so the two binaries never spend one refresh token twice.
- `lf-host` sends a module the credential its manifest declares, on every call. Only the declared
  fields go, and only over HTTPS or to a loopback address. A `credentialUpdate` the module answers
  is written back, from a failed answer too.
- `lf-host connect [<module>]` and `lf-host credential add|update|delete|list` match the TypeScript
  `lf` commands, file format and output. Sign-in works by loopback, `--headless`, or `--public`.
  `--public` finishes through `lf serve`'s `GET /oauth/callback`; lf-host provides the handler, and
  its `serve` mounts it.
- `lf-host completion <bash|zsh|fish>` prints a tab-completion script. It completes the subcommands
  and their flags, the installed and known module names, and the credential names.

### lfr-serve

- `lf-host serve` serves what `lf serve` does: a provider's webhook deliveries (and the older
  `/hooks/<external>/<install>` address), an external's emit and wake pushes, callback calls at
  `/api/cb/<id>`, and due work drained every second. Deliveries are verified by the same seven
  signature schemes and the same signed-inbound rule, with the same 100 KB and 1 MB limits.
- `lf-host` runs callbacks: a run mints them, `lf-host call <id> --body <file>` or the door calls
  them, and the body runs once under the run's lease. `lf-host cancel <run> [--reason]` cancels a
  run, and `lf-host run --webhook` takes one delivery. Either binary can resume what the other
  left, callbacks included.
- `lf-host` reads lf.yaml's `publicUrl`; a callback's link is under it.

### lfr-store

- `lf-host` keeps run state in Postgres when `--store postgres://…` (or lf.yaml's `store:`) says so.
  It uses the hosted product's own tables (`automations.trigger_run`, `parked_run`, `work`, …), so
  the database needs the hosted schema applied; lf-host refuses a database without those tables.
  The default stays the SQLite file `.lf/state.db`.
- `lf-host drain [--until-idle] [--max-seconds N]` is a worker over the work queue: it claims due
  rows one at a time, runs them and exits when nothing is due or the time is up. Any number of
  workers can drain one Postgres store at once, and every run's work is done once.
- A Postgres store's rows belong to one team (`--team <uuid>`, else a fixed uuid for lf). A worker
  claims only its team's work.

### lfr-merge

- The five lf-host streams (upgrade, model calls, Postgres store, secrets and credential commands,
  serve) are one binary. Callbacks and cancel requests are store methods, served by the SQLite file
  and by Postgres alike, so `lf-host serve`, `call` and `cancel` take `--store` too.
- A module external no longer needs `LF_SERVE_MODULE`: lf-host finds module-kit's `serve-module`
  in the project's node_modules, then in the workspace it was built in, and names the fix when it
  finds none. lf.yaml's `startTimeout` (seconds, default 30; or `--start-timeout`) is how long a
  started external has to print its listening line.
- The Postgres store connects over TLS (rustls), verifying the server by default; `sslmode`
  keeps its libpq meaning (`disable`, `prefer`, `require`, `verify-ca`, `verify-full`) and
  `sslrootcert` names a CA file. lf.yaml's `store:` may read the URL from the environment
  (`store: { env: LF_STORE_URL }`) or a secrets entry's `url` field (`store: { credential: db }`);
  a URL with its password written in lf.yaml is refused.
- On Postgres, a run's trace is kept where the hosted product keeps it (a movement step per
  segment on `trigger_run.steps`, at `diagnostics.trace`), so a run another worker resumed shows
  its whole trace.
- `maxRunCostUsd` in lf.yaml caps what one run may spend, as the platform's
  `MOVEMENT_MAX_RUN_COST_USD` does: a run that meets it pauses before the priced call that would go
  over it, and `lf resume <run>` carries on with its usage reset. A callback body, which cannot
  pause, fails at the cap instead.
- An inbound pull cursor (a notify-then-pull source's) is kept only by the SQLite store; a
  Postgres store refuses it, because the hosted product keeps it on a webhook subscription row lf
  has no counterpart for.
### ev4-cleanup

- Dev loop: `pnpm dev:oauth setup` signs an existing Dropbox credential in again when the fake
  OAuth provider no longer knows its refresh token (a fresh checkout, a reset), so the first
  refresh after setup succeeds. An injected WhatsApp document is now a PDF with a text layer, and
  `pnpm dev:whatsapp setup` also provisions `wa_document_intake`, which extracts from it.
- `pnpm checks:corpus`: the reader pass over the still incomplete corpus no longer prints an
  upgrade-rate failure (the floor is checked on the final pass), and the pinned test-only language
  version 99 is accepted rather than warned about.
### ev4-small

- Granola and Evertrace are now modules, `@lf/granola` and `@lf/evertrace` (`modules/granola`,
  `modules/evertrace`), loaded in process by the platform and served by `serve-module` everywhere
  else. Nothing changes for a team using either: the same requests, the same answers, the same
  writes and the same polled events, held by a recording of each old adapter replayed against the
  module both ways. Switching either back is one line (`BUILTIN_MODULES`).
- Both are polled sources with no inbound (no webhook, so no signed-inbound rule applies). Their
  poll is now the module's declared poll: five minutes, the same default as before, and the
  `pollIntervalSeconds` listen option still overrides it.
### ev4-dropbox

- Dropbox is a module: `@lf/dropbox` (`modules/dropbox`). Nothing changes for a team using it: the
  same requests and answers, held by a recording of the old
  adapter replayed against the module in process and served as a process over protocol 2.
  Switching back is one line (`BUILTIN_MODULES`).
- Dropbox's OAuth credential is declared by the module. The platform, as its host, refreshes a token
  about to expire through the secrets family against its own Dropbox app (so a refresh still runs
  once at a time across processes) and hands the module a working token. The dev loop's fake still
  stands in for Dropbox through the module's base URL override.
- Files cross as handles. A Dropbox file read is a handle (its path) that the host redeems through
  `resolveFileRef`; bytes a write carries are read through the host (`ctx.files`). The platform now
  provides `ctx.files` (a team's own bytes). A served module hosts the bytes of a file it returns at
  a short-lived one-use URL and reads a file value's bytes from the URL the host sent; a file it
  returns names its owner type and handle in the wire's spelling.
### ev4-google

- Google Sheets is a module: `@lf/google-sheets` (`modules/google-sheets`). Nothing changes for a
  team using it: the same requests, the same answers and the same writes (create, grant and share a
  spreadsheet, table rows and unique-by overwrites, tab appends, named cells, cells), held by a
  recording of the old adapter replayed against the module in process and as a process. Switching
  back is one line (`BUILTIN_MODULES`).
- The platform now refreshes a module's Google token itself, five minutes before it expires (as
  google-auth-library did), once per credential however many calls find it stale, and stores it
  back in the shape the connect flow wrote. Stored credentials are unchanged.
- The spreadsheets a user granted are the module's own state (`ctx.kv`); on the platform that is the
  same grants table the picker writes, so existing grants carry over untouched.
- `serve-module` keeps a module's state in files when given `MODULE_STATE_DIR` (one file per team),
  and serves one install's construction arguments from `MODULE_CONSTRUCTION_ARGS` (the protocol
  carries none).
- Google Drive is a module: `@lf/google-drive` (`modules/google-drive`). Nothing changes for a team
  using it: the same requests, answers and writes (granted folders and files, a folder's children,
  a file's fields and bytes, folder creates, Google Doc imports and uploads), held by a recording of
  the old adapter replayed against the module in process and as a process. Switching back is one
  line (`BUILTIN_MODULES`).
- A module can now read files out and be handed files in. A file it reads names itself by its own
  handle and the host names it as the install's, so a run can fetch its bytes later; a file handed
  to a write is read at its URL, or else from the platform's files.
- `serve-module` serves a file's bytes at a one-time URL of its own when the module resolves them
  from its provider (set `MODULE_PUBLIC_URL` when callers reach it through a proxy).
- The platform's own Drive calls (the older pipeline outputs) now get their token per call from the
  platform's Google client, and send through Node's fetch instead of node-fetch.
- Gmail is a module: `@lf/gmail` (`modules/gmail`). Nothing changes for a team using it: the same
  requests, answers and sends (the mailbox search, a message's fields, its attachments and their
  bytes, sends and replies with files, and the poll for arriving mail with its checkpoint), held by
  a recording of the old adapter, for a signed-in mailbox and a delegated one, replayed against the
  module in process and as a process. Switching back is one line (`BUILTIN_MODULES`).
- Gmail's credential reaches the module as one set of fields whichever way the mailbox was
  connected. A signed-in mailbox is refreshed by the platform five minutes before expiry and stored
  back as before; a delegated mailbox's tokens are minted per scope by the deployment's service
  account, held in memory until they near expiry (previously minted per call) and never stored.
  The mailbox allowlist is checked before the module is handed anything.
- In the dev loop a delegated Gmail mailbox now authenticates to the fake with a placeholder bearer
  token instead of an API key parameter.
### ev4-plugins

- The six bundled plugins are one module, `@lf/web` (`modules/web`). Nothing changes for a team
  using them: the same model calls, searches, scrapes and stored documents, in the same order, and
  the same answers, held by a recording of the old plugins replayed against the module in process
  and as a process. Switching one plugin back is one line (`BUILTIN_MODULES`).
- A movement may import them as the package, as well as one by one:
  ``import { `@lf/web` as web } from plugins``, then `web.fetchUrl(u)`. Existing imports are
  unchanged.
- `lf`: `@lf/web` runs as any plugin external does (`module:` naming `modules/web`). Off the
  platform it reads models through Anthropic and the web through Bright Data, on a `web` credential
  whose fields are all optional; with no scrape provider it reads a page with a plain request. It
  has no profile reader, gated-document browser or document store there, so a LinkedIn address or
  a gated deck fails, naming what is not available off the platform (the research plugins log that
  failure and read on, as for any page that fails).
- `examples/lf-custom-plugin`: a plugin module of your own, in one file with no imports, dropped
  into a project's externals.
### ev4-crm

- **Behaviour change (action may be needed): Affinity, Airtable and Attio webhooks are now refused
  when their subscription has no signing secret.** The three now run as modules that declare a
  signed inbound, and the host refuses a delivery whose secret is missing, blank or `pending`, or
  whose signature is wrong (Henry's 2026-10-17 rule, one rule for every scheme). Before, Affinity
  accepted every delivery when no Webhook Signature Key was set, and Attio and Airtable verified
  against an empty secret. Affinity listeners need the account's Webhook Signature Key on the
  credential, then the listen re-registered. The API logs at boot how many live subscriptions this
  refuses, per module (a count only).
- Affinity, Airtable and Attio are modules: `@lf/affinity`, `@lf/airtable`, `@lf/attio`
  (`modules/<name>`), each on its module line in `BUILTIN_MODULES`. Webhook URLs, valid signatures,
  stored credentials and the connect flows are unchanged. A recording of each old adapter against
  fake-channels replays identically against the module in process and over protocol 2 (Airtable
  over protocol 2 without its `base:` argument, which the protocol does not carry). Switching back
  is one line per module.
- The module kit lends a module the host's models (`ctx.models`: Affinity's fuzzy matches and
  location formatting) and a fetchable URL for a held file (`ctx.files.expose`: Airtable
  attachments); each is refused by name where a host lends none (the `serve-module` command line
  lends no models). A module's credential may carry `refresh`, the host refreshing it with its own
  OAuth app (the platform does so for Airtable when a token is refused).
- Airtable and Attio declare an OAuth 2 credential in the protocol's token fields; the platform
  reads and writes its existing rows in their stored field names. Airtable's webhook refresh worker
  now reaches Airtable through the registry, so it follows the line.
### ev4-chat

- Telegram is a module: `@lf/telegram` (`modules/telegram`). Nothing changes for a team using it,
  whether it brings its own bot or connected the platform's shared bot: the same Bot API requests
  and the same answers, held by a recording of the old adapter replayed against the module in
  process and as a process. Switching back is one line (`BUILTIN_MODULES`).
- The module kit's context gains the host's record of who linked their account (`identities`: the
  platform's `/start` handshake writes it; a host with none refuses a listing and resolves no
  actor) and the host's name for the install's credential (`credentialRef`), which an owned file
  carries so it is redeemed on the same install.
- A team's own Telegram bot still has no signed inbound: it is registered without a secret token,
  so the door's unguessable URL stays its secret. Declaring one would refuse every existing bot.
- Slack is a module: `@lf/slack` (`modules/slack`). Nothing changes for a connected workspace: the
  same Web API requests and the same answers, held by a recording of the old adapter replayed
  against the module in process and as a process. The installer flow, the shared app's doors and
  their URLs are unchanged. Switching back is one line (`BUILTIN_MODULES`).
- Slack's webhook door now verifies under the module's declared signed inbound (`slack_v0`, the same
  header): a subscription whose signing secret is missing, blank or a placeholder is refused, where
  before an empty secret was a key like any other. Every subscription the platform created holds a
  generated secret, so none is affected.
- Outside the platform (lf, a module served as a process), Slack's `SLACK_MESSAGE` composition needs
  a model the host does not give a module yet, so it refuses by name; write the text instead.
### ev4-conncreds

- A separately run module's server secret belongs to its install; the provider credential belongs
  to the connection. `connect hs_alice using alice_hubspot` and `connect hs_bob using bob_hubspot`
  against one install: every call is signed with the install's server secret and carries the
  credential the connection names, refreshed by the host with the install's OAuth app, and a
  rotated token is written back to that same credential (compare-and-swap on the platform's
  row, lf's entry).
- Platform: a remote install can hold the host's OAuth app per declared credential (stored with
  its secret, never in the manifest). A provider credential is a `REMOTE` credential bound to its
  module (`app_id`) and to the declared credential it fills (new nullable column
  `external_service_credentials.declared_credential`; existing rows are untouched and read as
  before). Before this, `using` on a remote module could name only the install's own credential,
  and no module was sent a declared credential, so no saved movement depended on the old meaning;
  a run naming the install's own credential still means "no provider credential".
- Both checkers: a connection naming a credential bound to another module is refused
  (`MOV_CRED_WRONG_ADAPTER`, as before), and so, now, is one bound to a credential the module does
  not declare. The catalog snapshot carries the binding (`credentials.<name>.credential`,
  `adapters.<name>.declaredCredentials`); install secrets are never offered to `using`.
- lf: a module that declares a credential is connected with `using` (as on the platform); one
  that declares none is connected as itself once its install entry holds the server secret. A
  hand-written `external:` entry works as before. lf-host checks the same bindings, sends the
  connection's credential and signs with the install's secret, as the TypeScript `lf` does.

### r-small

- A team's own Telegram bot is now registered by the platform with a random secret token, and every delivery to it must carry that token (a missing or wrong one is refused). The shared bot is unchanged.
- `@lf/web` off the platform now reads plain PDF, PowerPoint and spreadsheet links through the file-text package; only LinkedIn profiles and gated document sources are still refused.
- The builtins handbook chapter's sections are headed by the v5 spellings (`builtins#Text.join`, `builtins#List.sum`); the language search still finds a function by its old name but never shows it.

## [v0.11.0] - 2026-10-12

Language version 4, **Luminous Owl**, arrives. New automations are written in it. The deploy check
moves an existing automation up to it when it validates cleanly there. An automation with an error,
or with a move-up warning (`MOV_MATCH_MISS_CONTINUES`, `MOV_HANDLE_UPDATED_IN_PLACE`,
`MOV_HANDLE_READ_FOUND`: the same text now does something different), stays on its version, shows
Review and lists the diagnostics, and behaves exactly as before. Read each warning, edit what
assumed the old behaviour, and upgrade with `upgradeAutomation`, acknowledging it.

### Language version 4, Luminous Owl: what breaks

Each item applies only to an automation on Luminous Owl (4). Versions 1 to 3 keep their old
behaviour exactly (proved by a version 3 conformance corpus). Every rule, with examples and
rewrites, is in the [Luminous Owl migration guide](docs/language/luminous-owl-migration.md).

- **A named `match` yields a handle or absent.** A miss binds absent and the block carries on. Why:
  a miss ending the enclosing scope was never the intent, and it made `match` useless as a lookup.
  Guard with `== null`, `!= null`, `EXISTS` or `ISNULL`. Unguarded use where a value is required is
  `MOV_ABSENT_REQUIRED`, and so is a `link` or `unlink` whose end may be absent. Move-up warning on
  every bound match, held until acknowledged: `MOV_MATCH_MISS_CONTINUES`.
  - An unnamed `match … { }` is `MOV_MATCH_UNNAMED`: write `existing = match … { … }` then
    `if existing != null { … }`.
  - `link a -[:e]-> { match … }` is `MOV_LINK_MATCH_BODY_RETIRED`: bind the match, then
    `if to != null { link a -[:e]-> to }`.
- **`created` and `committed` leave the write handle** (`MOV_HANDLE_FIELD_RETIRED`). Why: they made
  a write handle a different type from a read. `-[:@old]->` carries the pre-write record instead, so
  an automation can say honestly whether it created or matched, and what changed. `.created` becomes
  `NOT EXISTS(h-[:@old]->)`. `.committed` becomes `FIRST(h-[:@old]->) != h` (TRUE when the write
  landed; under `dry_run` a write that matched lands on the handle itself), or is dropped where
  `dry_run` is a literal on the instance. A `dry_run` create has an empty `@old`, so for a created
  record `!= h` alone does not say the write landed. `committed` remains in the run log.
- **`write org { … }` on a write handle updates the record `org` names in place.** `org` reads the
  new values below the line; before, it kept the values of its own write. Why: the handle names a
  record, so a write to it should change what it shows. Move-up warning
  `MOV_HANDLE_UPDATED_IN_PLACE`, held until acknowledged, on the unnamed form and on
  `x = write org { … }`, which names the same record.
- **Reading a field the write did not set, off its handle, reads the record as the write found it.**
  Before, it read what the system handed back from the write, often nothing. A field set with `?:`
  or `+:` counts as not set. Why: the handle names the record, so its fields are the record's.
  Move-up warning on each such read, held until acknowledged: `MOV_HANDLE_READ_FOUND`.

### Language version 4, Luminous Owl: new

- `-[:@old]->` on any write handle: empty when the write created (under `dry_run` too), a snapshot
  of the record as it stood when it matched, the handle itself under `dry_run` when the write
  matched (an in-place write included), and the previous handle after a second write. `@old` on a
  match handle, a traversal landing or a local node is `MOV_OLD_EDGE_NOT_A_WRITE`; any other `@name`
  is `MOV_ARTIFICIAL_EDGE_UNKNOWN`.
- The named match pattern: `existing = match … { … }` then `if existing != null { … }`.
- A write off a record found earlier (`x = write c { … }` on a traversal landing or a matched
  record) is a write handle, with `@old`.

### Changes to what a saved automation does (every language version)

These apply to every language version. Full text: the [migration guide's
appendix](docs/language/luminous-owl-migration.md#appendix-every-version-changes-in-full).

- The `else` arm of a null test narrows absence. It accepts only programs that were refused before.
- An adapter edge or collection whose name starts with `@` is left out of the catalog with a note,
  instead of failing the connection's `describe`.
- An Affinity identity candidate carries the organisation's or person's fields as Affinity holds
  them, not the asserted values.

### Fixed

- An awaited `parallel` or `race` whose arms are built at run time (`await parallel(arms)`) now
  binds its result as a value that nobody can type, as the same combinator does without `await`.
  Before, it was bound as a record, so writing it into a field was refused even when the arms
  returned values. Arms that return records are now accepted there too, because the result is still
  not typed from what its arms return. The same holds, as before, for a literal arm that returns a
  record (`await parallel([() => { return org }])`). Typing the result from its arms, so both forms
  are refused, is a follow-up.

### Security

- Data from a connected system or a webhook is always treated as data. Before, a value that copied
  the shape of one of the engine's internal objects could be run as part of the automation: a
  webhook body or a field answer could make the engine follow its edges and evaluate expression text
  it carried. The engine now marks its own objects in a way no data can carry. No automation
  changes, and there is no new language version.
- A record placed inside a value is now refused when the automation is validated, as a record placed
  directly in a field already was. This covers a write or match field (`MOV_WRITE_FIELD_TYPE`) and a
  plugin argument that takes structured data or declares no type (`MOV_CALL_ARG_TYPE`), with the
  record under a key of a dict, in a list, or in either arm of an `IF`. The message names where in
  the value the record sits. Before, such an automation validated, and the connector or plugin
  received the engine's internal description of the record, including the connection's schema and
  credential name, and passed it to the vendor. Write a field off the record in its place. For a
  record the automation wrote, you can instead spread the fields it was written with (`{ ...org }`).
  Passing a whole record to a plugin argument that takes structured data still hands the plugin the
  record's fields. This applies to every language version, with no new version:
  - An affected automation shows a Validation Issue at the next release's deploy check. Its runs
    fail with `MOVENG_CHECK` until the record is taken out of the value.
  - Operators will see one `[DeployCheck] PRESERVATION FAILURE` log line for each affected
    automation. This is expected for this release.
  - The class is not fully closed. On language versions 1 and 2 only, a record handed back by a
    function called inside an expression (`company: f()`, `summarise(data: { a: f() })`) is still
    accepted, and is a follow-up. Those versions do not type a call written inside an expression.
    Versions 3 and 4 refuse it.
- A file placed inside a value is now refused when the automation is validated, as a record is. A
  file goes only into a field that holds files. This covers a write or match field
  (`MOV_WRITE_FIELD_TYPE`) and a plugin argument that takes structured data or declares no type
  (`MOV_CALL_ARG_TYPE`). The file may be under a key of a dict, in a list, in either arm of an `IF`,
  in a dict that is spread, among the fields of a record handed whole to a plugin, or handed back by
  a function. A file written straight into a field that is not a file field is refused the same way,
  a text field included. The message says "a file, not a value" and names where in the value the
  file sits. Before, only a file written straight into a json field was refused; otherwise the
  automation validated, and the connector or plugin received the file's internal descriptor. Put the
  file in a file field, or put its text in its place (`READ(f)` inside a value,
  `COALESCE(READ(f), "")` for a whole field). A field that only takes files still refuses a record,
  in either arm of an `IF` or in a spread list. This applies to every language version, with no new
  version:
  - An affected automation shows a Validation Issue at the next release's deploy check. Its runs
    fail with `MOVENG_CHECK` until it is edited. Operators will see one
    `[DeployCheck] PRESERVATION FAILURE` log line for each affected automation.
  - Attio pulled a file out of any field of a record it was writing and uploaded it as an
    attachment. So a file written into an Attio text field worked by accident; it is now refused at
    validation. Write it into a file field instead.
  - Not closed yet, and follow-ups:
    - on language versions 1 and 2 only, a file handed back by a function called inside an
      expression, for the same reason as a record;
    - a file passed to a plugin argument typed text, or a dict holding a file passed to one
      (`tag(label: f)`, `tag(label: { a: f })`);
    - a dict holding a file passed to a plugin argument typed file (`ocr(doc: { a: f })`);
    - a file joined into a text (`"x${f}"`), which renders as `[object Object]`.
- A record or file reached through `COALESCE`, `IF … THEN … ELSE … END` or `MULTI`, through a
  `through [ … ]` stage, through an extraction input, or through `AT` on a record is now refused
  when the automation is validated, or rendered as its fields. Before, the checker could not see the
  record or file there, and the engine handed its internal object onward, to a connector, a plugin,
  an extraction prompt, or a lookup. This applies to every language version, with no new version:
  - `COALESCE`, `IF` and `MULTI` hold what their operands hold. A record or file in any arm is
    refused where the direct form is (`MOV_WRITE_FIELD_TYPE`, `MOV_CALL_ARG_TYPE`), as in
    `company: COALESCE(org, "x")`, `summarise(data: MULTI(org))` or
    `title: IF c THEN f ELSE "" END`. A name bound to one carries its arms, so
    `x = IF c THEN f ELSE org END` then `upload: x` is refused, and so is `x = COALESCE(org, "x")`
    then `company: x`. `AND` and `OR` always give true or false, so a record among their operands
    goes nowhere and is still accepted.
  - A `through [ … ]` stage's argument is held to what the plugin takes, as a plain call's argument
    is (`MOV_CALL_ARG_TYPE`). A record passed whole to an argument that takes structured data, or
    that declares no type, is handed the record's fields, as a plain call's is. Before, the stage
    was handed the engine's internal object.
  - An extraction prompt shows a record as its fields, as a JSON object, at any depth
    (`extract from [org]`, `extract from [{ a: org }]`). Before, the prompt showed the engine's
    internal object, including its handle and the connection it came from. A file input is read as a
    file, as before. Every record in an input is checked, at any depth and in any arm of an
    operator, and so is a record passed whole to a plugin argument that takes structured data or
    declares no type:
    - a record whose fields include a file is refused (`MOV_EXTRACT_CONTENT`, `MOV_CALL_ARG_TYPE`),
      because the prompt or plugin would receive the file's internal descriptor. Pass the file as an
      input of its own, or its text (`READ(f)`). This is decided by the record's type, so a record
      whose system has a file field is refused even when that field is empty;
    - a system's record, whose fields are read one at a time, is refused: pass a dict of the fields
      it needs. So is a connection (`extract from [crm]`);
    - a file inside an input (under a key) is refused: pass it as an input of its own.
    - The engine refuses all of these too (`MOVENG_UNSUPPORTED`), so a file's descriptor never
      reaches a prompt.
  - `MULTI(…)` of records or files now has the type of a list of them, so `FIRST(MULTI(org))` is the
    record `org` is, and the field rules apply to it. A `MULTI` of plain values stays untyped, as
    before. `FIRST`, `LAST`, `ONLY` and `AT` at an index over a list whose type says nothing
    (`MULTI(org, "x")`, `COALESCE([org], ["x"])`) may hand back any member, so a record or file
    among the members is refused where it lands.
  - An adapter instance written straight into a field (`company: crm`, or `x = crm` then
    `company: x`, in a write or a match) is refused with `MOV_WRITE_FIELD_TYPE`, as
    `company: { a: crm }` already was. This is older than this change.
  - `AT(r, key)` on a record is refused with `MOV_AT_RECORD_KEY` for any key that is not an index
    (`AT(org, "graph")`, `AT(org, k)`, `AT(COALESCE(org, "x"), "graph")`). A record is not a map;
    read a field with a dot (`` org.`Name` ``). Before, such a lookup read nothing or the engine's
    internal member.
  - An affected automation shows a Validation Issue at the next release's deploy check. Its runs
    fail with `MOVENG_CHECK` until it is edited.

## Earlier releases

Releases before v0.11 are kept one file per minor line, newest first:

- [v0.10.x](docs/changelog/v0.10.md) (v0.10.0 to v0.10.9)
- [v0.9.x](docs/changelog/v0.9.md) (v0.9.0 to v0.9.1)
- [v0.8.x](docs/changelog/v0.8.md) (v0.8.0 to v0.8.5)
- [v0.7.x](docs/changelog/v0.7.md) (v0.7.0)
- [v0.6.x](docs/changelog/v0.6.md) (v0.6.0 to v0.6.2)
- [v0.5.x](docs/changelog/v0.5.md) (v0.5.0)
- [v0.4.x](docs/changelog/v0.4.md) (v0.4.0)
- [v0.3.x](docs/changelog/v0.3.md) (v0.3.0)
- [v0.2.x](docs/changelog/v0.2.md) (v0.2.0)
- [v0.1.x](docs/changelog/v0.1.md) (v0.1.0 to v0.1.2)

[Unreleased]: https://github.com/listen-fire/lf-platform/compare/v0.16.13...HEAD
[0.16.13]: https://github.com/listen-fire/lf-platform/compare/v0.16.12...v0.16.13
[0.16.12]: https://github.com/listen-fire/lf-platform/compare/v0.16.11...v0.16.12
[0.16.11]: https://github.com/listen-fire/lf-platform/compare/v0.16.10...v0.16.11
[0.16.10]: https://github.com/listen-fire/lf-platform/compare/v0.16.9...v0.16.10
[0.16.9]: https://github.com/listen-fire/lf-platform/compare/v0.16.8...v0.16.9
[0.16.8]: https://github.com/listen-fire/lf-platform/compare/v0.16.7...v0.16.8
[0.16.7]: https://github.com/listen-fire/lf-platform/compare/v0.16.6...v0.16.7
[0.16.6]: https://github.com/listen-fire/lf-platform/compare/v0.16.5...v0.16.6
[0.16.5]: https://github.com/listen-fire/lf-platform/compare/v0.16.4...v0.16.5
[0.16.4]: https://github.com/listen-fire/lf-platform/compare/v0.16.3...v0.16.4
[0.16.3]: https://github.com/listen-fire/lf-platform/compare/v0.16.2...v0.16.3
[0.16.2]: https://github.com/listen-fire/lf-platform/compare/v0.16.1...v0.16.2
[0.16.1]: https://github.com/listen-fire/lf-platform/compare/v0.16.0...v0.16.1
[0.16.0]: https://github.com/listen-fire/lf-platform/compare/v0.15.3...v0.16.0
[0.15.3]: https://github.com/listen-fire/lf-platform/compare/v0.15.2...v0.15.3
[0.15.2]: https://github.com/listen-fire/lf-platform/compare/v0.12.13...v0.15.2
[0.12.13]: https://github.com/listen-fire/lf-platform/compare/v0.12.11...v0.12.13
[0.12.11]: https://github.com/listen-fire/lf-platform/compare/v0.12.8...v0.12.11
[0.12.8]: https://github.com/listen-fire/lf-platform/compare/v0.12.6...v0.12.8
[0.12.6]: https://github.com/listen-fire/lf-platform/compare/v0.12.5...v0.12.6
[0.12.5]: https://github.com/listen-fire/lf-platform/compare/v0.12.4...v0.12.5
[0.12.4]: https://github.com/listen-fire/lf-platform/compare/v0.12.2...v0.12.4
[0.12.2]: https://github.com/listen-fire/lf-platform/compare/v0.12.1...v0.12.2
[0.12.1]: https://github.com/listen-fire/lf-platform/compare/v0.12.0...v0.12.1
[0.12.0]: https://github.com/listen-fire/lf-platform/compare/v0.12.0-rc.5...v0.12.0
[0.12.0-rc.5]: https://github.com/listen-fire/listen-fire/compare/v0.12.0-rc.4...v0.12.0-rc.5
[0.12.0-rc.4]: https://github.com/listen-fire/listen-fire/compare/v0.12.0-rc.3...v0.12.0-rc.4
[0.12.0-rc.3]: https://github.com/listen-fire/listen-fire/compare/v0.12.0-rc.2...v0.12.0-rc.3
[0.12.0-rc.2]: https://github.com/listen-fire/listen-fire/compare/v0.11.0...v0.12.0-rc.2
[v0.11.0]: https://github.com/listen-fire/listen-fire/compare/v0.10.9...v0.11.0
