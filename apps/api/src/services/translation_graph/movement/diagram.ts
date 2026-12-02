// The automation's diagram, drawn on the server from the checked program.
//
// One projection serves every mount: the editor's Diagram tab (through the
// tRPC view), the public story link and the chat app. A second
// implementation of "what does this program do" is how two pictures of one
// automation start disagreeing. The server already holds what the drawing
// needs (the team's catalog snapshot, the pin routing, the provisioned
// addresses), so the browser never loads the parser and the link page and the
// chat app receive finished data.

import {
  BridgeError,
  LANGUAGE_VERSION,
  MovementParseError,
  RustCheckRefused,
  diagnosticSeverity,
  storyAnalysisInRust,
  type CatalogSnapshot,
  type Diagnostic,
  type LanguageVersion,
  type StoryAnalysis,
} from 'movement-lang';
import { RENDERER_VERSION, renderProgram, vocabularyFromManifests, type ManifestWords } from '@listen-fire/bpmn';
import { LRUCache } from 'lru-cache';

import type { DiagramProblem, DiagramResult, DiagramValidity } from 'diagram-view/view';
import type { TeamId } from '../../../generated/kysely/core/Team';
import { readByEveryReaderOf } from '../../access/decide';
import { getAdapterManifest } from '../adapters/registry';
import type { CatalogAudience } from './audience';
import { movementCatalogForTeam, type TeamMovementCatalog } from './catalog';
import { parseRefusalDiagnostic, routeOf } from './language_route';
import { inboundAddressOf } from './provision';
import { getMovementRow, listDerivedTriggerRows, movementIdsByNames, type MovementValidityStatus } from './store';
import { movementSourceHash } from './version_store';

export type { DiagramProblem, DiagramResult, DiagramValidity, DiagramView } from 'diagram-view/view';

/**
 * A diagram is a saved automation's own picture, drawn against every
 * connection it runs on, so every reader (and the public link, which has no
 * person) sees the same one. Who may see it is the automation's read; it
 * describes no connection a reader could not already name from the text, nor
 * any imported file a reader could not read (`drawableSnapshot`).
 */
const DIAGRAM_AUDIENCE: CatalogAudience = { for: 'run' };

export interface DiagramRow {
  id: string;
  teamId: string;
  name: string;
  source: string;
  validityStatus: MovementValidityStatus | null;
  /** The movement's pin; absent (an unsaved preview) ⇒ the current version. */
  languageVersion?: LanguageVersion;
}

/** A saved movement's diagram, for its author: uncached, so an edit shows at once. */
export async function diagramForMovement(input: { teamId: string; id: string }): Promise<DiagramResult | null> {
  const row = await getMovementRow(input);
  if (!row) return null;
  return projectDiagram(row);
}

export async function projectDiagram(row: DiagramRow): Promise<DiagramResult> {
  const movement = { id: row.id, name: row.name };
  const pin = row.languageVersion ?? LANGUAGE_VERSION;
  const route = routeOf(pin);
  switch (route.kind) {
    case 'refused':
    case 'dropped':
      return unreadable(movement, [problemOf(route.diagnostic)]);
    // Only the installed release's renderer is kept: a pin it cannot read is
    // drawn once the automation is upgraded, never by an older renderer.
    case 'legacy':
    case 'carried':
      return { ok: false, reason: 'pinned', movement, problems: [upgradeProblem(pin)] };
    case 'installed':
      return installedDiagram(row, movement, route.pin);
    default:
      return unhandled(route);
  }
}

async function installedDiagram(row: DiagramRow, movement: { id: string; name: string }, pin: LanguageVersion): Promise<DiagramResult> {
  // Same fallback the authoring path takes: assembling a source-scoped catalog
  // needs the source to parse, and the whole point of the unreadable branch is
  // that it may not. `types: []` describes nothing, so reporting a missing
  // bracket never loads a graph.
  let teamCatalog: TeamMovementCatalog;
  try {
    teamCatalog = await movementCatalogForTeam(row.teamId as TeamId, {
      audience: DIAGRAM_AUDIENCE,
      source: row.source,
      ...(row.languageVersion !== undefined ? { languageVersion: row.languageVersion } : {}),
    });
  } catch (e) {
    if (!(e instanceof BridgeError || e instanceof MovementParseError)) throw e;
    teamCatalog = await movementCatalogForTeam(row.teamId as TeamId, { audience: DIAGRAM_AUDIENCE, types: [] });
  }

  // The check's own walk: the verdict and the picture come from one answer.
  // The drawing reads imported files from the same snapshot the check
  // resolved them against, so a library is drawn as it was checked, unless
  // one of the automation's readers may not read it.
  const snapshot = runSnapshotOf(teamCatalog);
  let analysis: StoryAnalysis;
  try {
    analysis = storyAnalysisInRust(row.source, snapshot, { languageVersion: pin });
  } catch (error) {
    if (!(error instanceof RustCheckRefused)) throw error;
    return unreadable(movement, [problemOf(parseRefusalDiagnostic(error))]);
  }

  const addresses = addressesOf(await provisionedListeners(row.id), row.name);
  const rendering = await renderProgram(row.source, {
    analysis,
    languageVersion: pin,
    vocabulary: vocabularyFromManifests(manifestsOf(Object.keys(snapshot.adapters)), { addresses }),
    snapshot: await drawableSnapshot(snapshot, row),
  });
  if (!rendering.ok) return unreadable(movement, rendering.diagnostics.map(problemOf));
  return {
    ok: true,
    view: {
      movement: { ...movement, validity: row.validityStatus ?? 'valid' },
      xml: rendering.xml,
      steps: rendering.steps,
      rendererVersion: RENDERER_VERSION,
    },
  };
}

/**
 * The run snapshot with only the imported files every reader of the
 * automation may read. A library has its own read list, and a drawn library
 * shows its statements, its values and its connections; the story link shows
 * the drawing to whoever holds it. A file left out is drawn as an opaque call,
 * as it would be with no snapshot. Every file the import closure reaches is
 * ruled against the automation's own readers, so a library a library imports
 * answers to them too.
 */
async function drawableSnapshot(snapshot: CatalogSnapshot, row: DiagramRow): Promise<CatalogSnapshot> {
  const files = Object.entries(snapshot.files ?? {});
  if (files.length === 0) return snapshot;
  const ids = await movementIdsByNames({ teamId: row.teamId, names: files.map(([name]) => name) });
  const readable = await readByEveryReaderOf({ teamId: row.teamId, id: row.id }, [...ids.values()]);
  const drawable = files.filter(([name]) => {
    const id = ids.get(name);
    return id !== undefined && readable.has(id);
  });
  return { ...snapshot, files: Object.fromEntries(drawable) };
}

/** What each adapter in the run snapshot declares about itself. Every one,
 *  not only those the program's own file connects: a system only an imported
 *  file connects is drawn too, and must be named as it would be in the
 *  program's own file. Words for an adapter nothing draws are unused. */
function manifestsOf(adapterTypes: readonly string[]): ManifestWords[] {
  return adapterTypes.flatMap((adapterType) => {
    const manifest = getAdapterManifest(adapterType);
    if (!manifest) return [];
    const { icon, eventPhrase } = manifest.vocabulary ?? {};
    return [
      {
        adapterType,
        displayName: manifest.displayName,
        vocabulary: { ...(icon === undefined ? {} : { icon }), ...(eventPhrase === undefined ? {} : { eventPhrase }) },
      },
    ];
  });
}

export interface ProvisionedListener {
  /** The channel: the source adapter slug. */
  kind: string;
  /** The movement this listener fires. */
  movementName: string | null;
  /** Where mail for this listener is sent (`inbox+deals@…`), or null. */
  inboundAddress: string | null;
}

/**
 * The inbound address each adapter lends the start's sentence. An address
 * exists because a listen was provisioned with the keys its WHERE names, so
 * only the listener that fires this movement lends one; two listens on one
 * channel firing one movement cannot be told apart, so neither does, and the
 * sentence then says what the script alone supports.
 */
export function addressesOf(listeners: readonly ProvisionedListener[], movementName: string): Record<string, string> {
  const byKind = new Map<string, ProvisionedListener[]>();
  for (const listener of listeners) {
    if (listener.movementName !== movementName) continue;
    byKind.set(listener.kind, [...(byKind.get(listener.kind) ?? []), listener]);
  }
  const addresses: Record<string, string> = {};
  for (const [kind, matching] of byKind) {
    const [only] = matching;
    if (matching.length === 1 && only?.inboundAddress) addresses[kind] = only.inboundAddress;
  }
  return addresses;
}

async function provisionedListeners(movementId: string): Promise<ProvisionedListener[]> {
  return (await listDerivedTriggerRows(movementId)).map((listener) => ({
    kind: listener.kind,
    movementName: listener.firedMovementName,
    inboundAddress: inboundAddressOf(listener.config),
  }));
}

function runSnapshotOf(teamCatalog: TeamMovementCatalog) {
  if (teamCatalog.runSnapshot === undefined) throw new Error('a release pin is checked against its run snapshot');
  return teamCatalog.runSnapshot();
}

function unreadable(movement: { id: string; name: string }, problems: DiagramProblem[]): DiagramResult {
  return { ok: false, reason: 'unreadable', movement, problems };
}

function problemOf(diagnostic: Diagnostic): DiagramProblem {
  return { code: diagnostic.code, message: diagnostic.message, severity: diagnosticSeverity(diagnostic), span: diagnostic.span };
}

function upgradeProblem(pin: LanguageVersion): DiagramProblem {
  const start = { line: 1, col: 1 };
  return {
    code: 'MOV_LANGUAGE_VERSION_UNSUPPORTED',
    message: `This automation is pinned to language ${pin}. Upgrade this automation to see its diagram (upgradeAutomation).`,
    severity: 'error',
    span: { start, end: start },
  };
}

function unhandled(value: never): never {
  throw new Error(`unhandled case: ${JSON.stringify(value)}`);
}

/**
 * The same diagram, memoised on the program it was drawn from.
 *
 * The public link draws at SERVE time (that is what keeps the page honest
 * about a movement that changed), but a link that gets opened, shared and
 * prefetched would otherwise re-run the checker on every hit. So the key is
 * everything about the ROW the diagram is drawn from: any save invalidates by
 * construction. The words side reads adapter manifests and the provisioned
 * addresses, and which imported files are drawn reads their read lists: all
 * drift without the movement changing, and the short TTL bounds that, a
 * narrowed list included.
 */
const servedDiagrams = new LRUCache<string, DiagramResult>({ max: 200, ttl: 60_000 });

export async function servedDiagram(input: { teamId: string; id: string }): Promise<DiagramResult | null> {
  const row = await getMovementRow(input);
  if (!row) return null;
  const key = [row.id, row.updatedAt.getTime(), movementSourceHash(row.source), row.name, row.validityStatus ?? '', row.languageVersion].join(':');
  const hit = servedDiagrams.get(key);
  if (hit) return hit;
  const projected = await projectDiagram(row);
  servedDiagrams.set(key, projected);
  return projected;
}
