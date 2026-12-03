# One-off SQL backfills

Hand-written, operator-run maintenance SQL — NOT migrations. Files here are
**not** applied automatically by `schema:migrate`; a human runs them against a
target database on purpose, after eyeballing the accompanying dry-run report.

Convention per backfill: a `<date>_<name>.report.sql` (read-only SELECT of what
would change) and a `<date>_<name>.apply.sql` (transaction-wrapped, idempotent
writes). Each file carries a header comment stating what it does and how to run
it. Run the report first, eyeball, then the apply:

```bash
psql "$DATABASE_URL" -f <date>_<name>.report.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <date>_<name>.apply.sql
```

Run as a role that owns the tables / bypasses RLS. Applies are idempotent —
safe to re-run.

A backfill whose "what to write" can only be produced by running application
code lives as a script instead, with its report/apply pair expressed as a
read-only check flag and a write mode. It is still an operator-run backfill and
is documented here, so this is the one place to look.

## 2026-11-10_access_statements_for_what_exists (script, also a deploy step)

Access statements say who may read or write an automation and use a
connection, and a thing with none admits nobody. This states every automation
and connection that has none with the reach it has today, through the same rule
a creation with no person uses (`services/access/no_person.ts`), so turning on
the access checks changes nobody's reach: the team may read, write and use it.
It reads no source and no pin to state an automation or a connection. It writes only to things with no
statement at all, so it is safe to re-run, and it never changes a thing a person or a creation stated.

It also gives every file that exports (a library, found by a line that starts with `export`, then
confirmed by the parser) a use list equal to who may read it today: its read list and its write list,
since whoever may write may read. That keeps today's importers importing once use on a library is
checked. A file that already has a use list keeps it.

It is not a `.sql` migration because the rule is code. `deploy:render-pre` and
the compose `migrate` one-shot run it after the schema migrates, on every
deployment, and it fails the deployment when it cannot finish.

```bash
# report — read-only: what is unstated, per team
pnpm access:state-unstated --check [--team <teamId>]

# apply — state it, one transaction per team
pnpm access:state-unstated [--team <teamId>]
```

On that first deployment the previous api keeps serving while the backfill runs,
and what it creates in that window has no statement. `up.sh` runs the backfill
once more after the new api is healthy; on Render, run
`node build/scripts/state_unstated.js` once by hand after the first deployment.

Each thing a run states is logged with its id and kind. A run in a team that
already has statements also warns for each: after the first run an unstated
thing is one a creation path did not state, which is a bug to report.

Outstanding connect links are not backfilled: a link minted before links carried
a use list is refused at its landing with a plain message, expires within 24
hours anyway, and the row cannot tell one from the Telegram link that carries
none by design. Minting a fresh link is the remedy.

## 2026-12-03_mcp_credentials_grouped_by_server (script, also a deploy step)

Each MCP server a team connects to is a record (`automations.mcp_server`), and
each MCP credential points at its server. Two credentials are under one server
when their URLs match without the query string and fragment (which can carry a
key), ignoring a trailing slash and the host's letter case. Every path that
stores or changes an MCP credential places it; this places the ones stored
before, oldest first, so a server's creator is whoever connected to it first.

It is not a `.sql` migration because a credential's URL sits inside its
encrypted contents: it needs `ENCRYPTION_MASTER_KEY` and
`ENCRYPTION_SALT_BASE64`. `deploy:render-pre` and the compose `migrate`
one-shot run it after the access statements, on every deployment. A placed
credential is never read again, so a re-run changes nothing. A credential it
cannot decrypt or read is counted as unreadable and left under no server, on
every later run too. It fails the deployment when the database fails it, or
when the key opens none of the credentials it finds and none of the newest
other stored credentials either (a wrong key pair).

```bash
# report — read-only: how many credentials would be grouped, per team
pnpm mcp:group-credentials --check [--team <teamId>]

# apply — place them
pnpm mcp:group-credentials [--team <teamId>]
```

The previous api keeps serving while the deploy step runs, and an MCP
credential it stores in that window is under no server. `up.sh` runs the step
once more after the new api is healthy; on Render, run
`node build/scripts/group_mcp_credentials.js` once by hand after the first
deployment that carries it.

## 2026-08-18_valuations_cache_degree_buckets (script)

The valuations cache became degree-bucketed: each row is now the sum of the
roll-up's leaf lots at one (event, asset, causal degree, tracking, flow side),
which is what lets a cached read answer *direct* realised value — the cash the
company itself paid, as opposed to cash out of whatever it turned into. Rows
written before the migration carry no degree and were deleted by it, so every
team's cache must be recomputed. Recomputing is pure derivation from the walk:
nothing else in the database is read or written.

```bash
# report — read-only: is every cached read identical to the full walk?
pnpm refresh:valuations-cache --team <teamId> --check

# apply — recompute; per-investment delete-and-rewrite, so re-runs are no-ops
pnpm refresh:valuations-cache --team <teamId>
```

An investment with no cached rows is reported as `uncached`, never as a
disagreement: the read path treats it as a cache miss and falls back to the
walk, so an unrefreshed cache is slow, never wrong. Equivalence to the walk is
also pinned by `lib/valuations/__test__/cache_acquisition_rollup.integration.test.ts`.

## 2026-07-23_wind_down_disposals

Completes the asset disposal that the pre-fix wind-down missed for
already-wound-down companies (SPV-profiled holdings and SPV-issued equity were
never marked down; no transfers were ever created). Writes exactly what the
disposal service (`lib/valuations/commands/wind_down.ts`) now writes, against
each company's existing `LIQUIDATION` event. Equivalence to the service is
proven by `lib/valuations/commands/__test__/wind_down.integration.test.ts`.
