# Upgrading a Listen-Fire installation

An upgrade is one lever: the tag in `LISTEN_FIRE_VERSION`. Everything else — which units you run, your credentials, your data — is untouched by it.

The same procedure applies wherever the installation runs, because every deployment starts the same published images. Only the "pull and restart" step differs (compose here; a blueprint deploy or a `gcloud run deploy` elsewhere).

**Do it on a copy first.** Restore your snapshot into a throwaway installation, upgrade that, and run the checks. A migration that is wrong for your data is discovered there rather than in your production window.

## Before

**Read the release notes in [CHANGELOG.md](../CHANGELOG.md) for every tag between the one you are on and the one you are going to.** Releases are cumulative but their notes are not: a required environment variable introduced in `v0.2.0` still applies when you jump from `v0.1.0` to `v0.3.0`.

**A self built api needs Node 24.20 or later from the release that moves the images to Node 24.23.0** (your own Dockerfile, a buildpack, a VM); the published images already carry it.

**Know which version you are on.** `curl -s http://localhost:8081/healthz/workers` reports it as `version`, and the web UI shows it under Settings → About.

## 1. Snapshot the database

There is no down-migration path. **The snapshot is the rollback.**

```bash
# from deploy/ — the bundled database
docker compose exec -T postgres pg_dump -U listenfire -Fc listenfire > listenfire-$(date +%Y%m%d-%H%M).dump
```

On an installation that names its own database, snapshot it the way that provider does (a Cloud SQL backup, an RDS snapshot) or run `pg_dump "$DATABASE_URL" -Fc` from anywhere that can reach it. There is no `postgres` container to exec into: see SELF_HOSTING.md, "Bringing your own datastores".

The `listen-fire-config` volume holds the encryption keys every stored credential is encrypted under. An upgrade never rewrites it — but a database restored without the matching config volume is permanently unreadable, so back it up too if you have not already (see SELF_HOSTING.md, "What the installation generates for itself").

## 2. Bump the tag

In `deploy/.env`:

```
LISTEN_FIRE_VERSION=v0.2.0
```

## 3. Pull and restart

```bash
# from deploy/
./up.sh core knowledge automations           # pulls the new tag and waits for health

# or, run compose yourself — COMPOSE_PROFILES in .env names the optional pieces
docker compose pull
docker compose up -d
```

**Either option is safe for an installation behind a real hostname.** `up.sh` supplies `API_BASE_URL`, `WEB_BASE_URL`, the three ports and `LISTEN_FIRE_BIND` only as defaults for an installation that names none, so a production `deploy/.env` survives an upgrade run through it with its own URLs and its own bind address intact.

On `v0.1.0` it did not: `up.sh` exported those values, an exported value wins over `deploy/.env`, and an upgrade through it silently republished the installation at localhost — every capability link unreachable, the session cookie no longer `Secure` and dropped by the browser, every re-registered webhook pointing at nowhere. **Upgrading FROM `v0.1.0`, use `docker compose`** — the `up.sh` you run is the old one in your checkout until you have pulled this repository too.

Migrations run as the one-shot `migrate` service, to completion, **before** the new api starts — the api's `depends_on` says so, so a restart never races the schema. That is where an upgrade fails if it is going to: `docker compose logs migrate`.

Before the deploy check, the same one-shot states what has no access statement yet: every automation and connection saved before statements existed is given the reach its team has today (the team may read, write and use it), so the access checks change nobody's reach. A thing that already has a statement is never touched, so a second run changes nothing. It fails the upgrade if it cannot finish.

The statement step runs a second time once the new api is healthy, to catch what the previous api created while it ran. `up.sh` does this for you. Anywhere else, run it yourself: on an installation that runs `migrate` as a job (Cloud Run, say), execute the whole job again; on one with a pre-deploy command (Render), run `node build/scripts/state_unstated.js` from a shell on the api. Running the whole job again is safe: the migrations have nothing left to apply, the statement step touches only what is unstated, and the deploy check sees this release was already checked and does nothing.

After the statement step the same one-shot puts each MCP credential under the server its address names (`group_mcp_credentials.js`); it decrypts them, so it needs the installation's `ENCRYPTION_MASTER_KEY` and `ENCRYPTION_SALT_BASE64`, which compose sources for it. After a rolling deploy, run `node build/scripts/group_mcp_credentials.js` once more by hand (as for the statement step above; `up.sh` does this for you), so an MCP credential the previous api stored while it ran is grouped too.

If MCP connections are on, check your MCP credentials' addresses before this step. Grouping makes each server's address, without its query string, visible to everyone on the team, private credentials included. A key carried in the address's path (for example `…/s/<key>/mcp`) would show as the server's name: move it into the token field, or replace the credential, first.

Stop the previous api's drain before the new api starts. While it runs, the previous api still creates automations and connections with no statement; the statement run above gives them one.

The same one-shot then runs the deploy check, once per release. Every saved automation is written for a language release (its pin, shown as a version such as 0.12.0); the check re-validates each one and moves none: an automation moves to a newer release only when someone upgrades it. It reports which ones validate cleanly under the new release's current version, and for the rest shows what stands in the way on the automation in the app and as a `Validation Issue` event. It fails the upgrade in three cases only: while a run is parked on a language version this release does not run (see "Before upgrading: automations on language versions 1 to 4 or 0.12"), when it cannot tell whether one is, and when it cannot queue the release's subscription sync (below). Run the step again to retry: a failed run records nothing. Anything else that stops it finishing is logged, and the upgrade goes on. `up.sh` prints its summary once the api is healthy; `docker compose run --rm --no-deps --entrypoint /usr/local/bin/with-generated-env api node build/scripts/deploy_check.js --summary` prints it again.

On its first run for a release the deploy check also queues one subscription sync, which the new api's drain runs: a listen pinned to a version this release carries, on a webhook, takes over the subscription it had under the previous release, so its webhook at the source is unchanged. Deliveries in the seconds between the new api taking traffic and that sync are kept but heard by no carried listen; replay them from the connection's recent deliveries if they matter.

**No service of the previous release may run once this one starts.** That means every api and drain, including a drain inside the api. A listen pinned to a carried version polls under its own name on this release; a previous release's service still polling under the old name starts that poll again from nothing and fires what this release also fires. Stop the previous release's services, then start this one. On Cloud Run that means no revision of the previous release still running a drain, not only no traffic to it.

Migrations are forward-only and append-only from `v0.1.0`. A published release never edits or removes a migration an earlier release applied, so the ledger of a running installation is always a prefix of the new version's, and applying the difference is the whole of the schema change.

## Disk

Images live on the boot disk — under containerd's own root by default, not just Docker's — so a small boot disk fills after two or three api versions (the api image alone is around 4GB), and a pull that runs out of space half way fails silently and leaves the installation on the old version. `up.sh` guards both ends of that: it refuses to start when the filesystem holding the image store has less than roughly twice the api image free, naming the path and the free and required GB, and — once the new version is healthy — it prunes every `ghcr.io/listen-fire/{api,web,admin}` tag except the one just started and one recorded rollback target, plus dangling layers. `--no-space-check` skips the refusal (for a machine this script cannot see the disk of, or an operator who has already freed space); `--keep-images` skips the pruning. Running `docker compose pull && docker compose up -d` yourself instead of `up.sh` gets neither — prune by hand with `docker images` and `docker rmi`.

## 4. Check

```bash
# the version you asked for is the version answering
curl -s http://localhost:8081/healthz/workers | grep -o '"version":"[^"]*"'

# every loop of every mounted unit, and nothing from a unit you do not run
curl -s http://localhost:8081/healthz/workers

# the units and identity provider this installation claims
curl -s http://localhost:8081/api/public/capabilities
```

Then sign in, open a page from each unit you run, and — if you run automations — run one you already trust and compare it to its last run before the upgrade.

`deploy/smoke.sh` is the full end-to-end version of these checks, but it builds from source and destroys its volumes between shapes, so it is a check on the code rather than on your installation. Do not point it at a stack you care about.

## Rolling back

Restore the snapshot and re-pin the previous tag. In that order — an older api against a newer schema is not a supported combination, and the migrations cannot be undone.

```bash
# from deploy/
docker compose down          # keeps the volumes
# put the previous tag back in .env
LISTEN_FIRE_VERSION=v0.1.0

docker compose up -d postgres
docker compose exec -T postgres psql -U listenfire -d postgres \
  -c 'DROP DATABASE listenfire' -c 'CREATE DATABASE listenfire'
docker compose exec -T postgres pg_restore -U listenfire -d listenfire < listenfire-<stamp>.dump

docker compose up -d
```

With your own database, the middle three commands are your provider's restore instead, and the first and last are unchanged.

Anything that happened between the upgrade and the rollback is in the newer database and not in the snapshot; it is lost. That window is the reason to upgrade a copy first and to keep the production window short.

**Do not `down -v`.** It destroys `listen-fire-config` along with the data, and every stored third-party credential in the database you just restored becomes permanently unreadable.

## Before upgrading: automations on language versions 1 to 4 or 0.12

This release runs automations pinned to 0.16 and to 0.15; a 0.15 automation keeps its pin and runs on the carried 0.15 engine. It runs nothing on language versions 1 to 4 or 0.12, and carries no engine for what their runs were paused on. Upgrading such an automation straight to the current language stays supported.

The deploy check stops the deployment while a run of such an automation is parked, whatever it waits on (a question, a callback, a reply or a timer). **Before you deploy, on the release you run now,** run these two queries, read only, against the database. The deploy check cannot be run first: it runs in the new release's `migrate` step.

```sql
-- the automations on language versions 1 to 4 or 0.12
select m.team_id, m.name as automation, m.language_version as version
from automations.movement m
where m.language_version in ('1', '2', '3', '4') or m.language_version like '0.12.%'
order by m.team_id, m.name;

-- the parked runs that stop the deployment
select r.team_id, m.name as automation, v.language_version as version, r.id as run
from automations.trigger_run r
join automations.movement_version v on v.id = r.movement_version_id
join automations.movement m on m.id = v.movement_id
where r.host = 'platform'
  and r.status = 'parked'
  and (v.language_version in ('1', '2', '3', '4') or v.language_version like '0.12.%')
order by r.team_id, m.name, r.id;
```

- Answer or cancel each run the second query lists, on the release you run now. After the deploy it cannot continue, and going back means restoring the snapshot.
- Leaving 0.15.x, an installation whose second query returns nothing has nothing to do here.

**What the deploy check tells you.** It prints every automation on those versions, with the remedy, and every run of theirs parked; if any is parked, it stops the deployment and says to answer or cancel each run on the release that parked it.

**After the deploy, an automation on those versions is held.** It does not run, listen, resume or present until it is upgraded. Its text is still checked, by the frozen 0.12 parser, and it upgrades through that parser.

## Rolling out beside 0.12.13

Services restart one at a time, so for a while an old service and a new one share the database. In either order nothing is lost and nothing fires twice, on these terms:

- **Upgrade nothing, and create no automation, until every service is on this release.** A service still on 0.12.13 reads a current version's rows as its own: its drain polls them and fails each run by name, and its save can remove their webhooks. Upgrades come after the rollout.
- **A delivery at a new door waits for a new drain.** An old drain leaves its reading row alone, untouched, and the row's events run once a new drain has read it.
- **Schedules and polls take turns.** Old and new drains use the same work rows and the same cursors. A row is held by one lease at a time, so an occurrence or a page fires once, whichever drain takes it.
- **A Run now of a 0.12 automation waits until a service on this release drains it.**

## Upgrading an automation off 0.12

An upgrade keeps your automation's place: a schedule or a poll carries on from where it stood, so nothing is missed and nothing fires twice. If a listen's place cannot be carried (it cannot be told from a listen just like it, or its place cannot be read), it is never guessed at: the upgrade's answer and the log name that listen, and it starts from its first poll, missing what arrived after its last one. It waits up to 30 seconds for what is still on its way under 0.12, then says so and moves nothing; ask again. A listen on Attio cannot be rewritten for you: the upgrade names what stands in the way.

## Upgrading an automation off 0.15

An upgrade keeps your automation's place here too: each schedule and poll carries on from where its 0.15 listen stood, whatever an earlier release left under the name it polls under on 0.16, so nothing is missed and nothing fires twice. A listen whose place cannot be told from a listen just like it starts from its first poll, and the upgrade's answer names it.
