// Movement-language catalog backed by the host's real registries.
//
// `movement-lang` stays pure: its checker consumes an injected `Catalog`
// interface. This module is apps/api's implementation of that interface.
// Two tiers:
//
//   - `staticCatalogFromManifests` (M3) — construction-free: adapter
//     existence + construction args from the static manifests, plugins from
//     the engine package's plugin declarations, credentials/instance-schemas injected by
//     the caller (thin hardcoded fixtures for tests).
//   - `movementCatalogForTeam` (M5) — the per-team catalog: credentials
//     from `external_service_credentials` (keyed by an identifier-safe
//     projection of the row's `name`), instance schemas from each
//     adapter's REAL `listEntryPoints()` / `describe(typeId)` introspection
//     under the team's resolved credentials (the same path the TG editor's
//     `listEntryPoints` / `describeTypes` endpoints ride). The knowledge
//     graph rides that ONE path like any other adapter — its schema is its
//     own introspection, not a second DB-direct projection.
//
// The movement surface names types/edges/fields by the adapter's NATURAL
// name (`crm.Companies`, `kg.\`Funding Round\``) — the adapter's displayName
// / reference name. Natural→internal translation rides the ADAPTER LAYER (an
// introspection-derived `AdapterNameResolver`, adapters/name_resolution.ts —
// each adapter builds its own; the engine/host carries none);
// the catalog produces ONLY the checker's surface schemas (per-instance from
// `instanceSchemaFromDescriptors`) and holds NO per-adapter naming logic. The
// KG is not special — its resolver comes from its own introspection like every
// other adapter's.
//
// Still stubbed in the team catalog (honest gaps, kept loud here):
//   - construction args beyond `credentials` — manifests don't declare a
//     construction-config block yet (same TODO as the static catalog).

import { LANGUAGE_VERSION, RUN_HOST_UNITS, entryPositionKeyOf, spellName, instanceSchemaKey, catalogSnapshotOf, type AdapterSpec, type Catalog, type CatalogSnapshot, type CredentialSpec, type SchemaFieldType, type InstanceSchema, type LanguageVersion, type PluginSpec, type ResolveFile } from 'movement-lang';
import { isLegacyLanguageVersion, parseMovementExpression, type LegacyPluginSpec } from 'legacy-lang';
import { parseTraversalPath, referencedConstructions, referencedFileImports, scanInstanceChains, surfaceNotEnumerated, type ConstructionRef, type InstanceChain } from 'legacy-lang';

import type { Expression } from 'movement-lang/expression/types';
import type { Principal } from 'principal';
import type { TeamId } from '../../../generated/kysely/core/Team';
import type { CatalogAudience } from './audience';

import { accessTo, readableIds } from '../../access/decide';
import type { AdapterManifest } from 'movement-engine/public/adapter';

import { neverAsAny } from 'movement-engine/public/types';
import { availableChatModels } from 'movement-engine/public/models';
import { getAutomationsQb } from '../../../lib/kysely';
import ExternalServiceType from '../../../generated/kysely/automations/ExternalServiceType';
import {
  makeMetaPosition,
  positionLabel,
  type Position,
} from 'movement-engine/public/catalog';
import { connectMethodForType } from '../../credentials/connect_link';
import { isLegacyApp } from '../../credentials/app_id';
import { isCurrent } from '@listen-fire/language-versions';
import { isCredentialType } from '../adapters/credential_type';
import { indexManifestsByName, listAdapterManifests } from '../adapters/registry';
import { adapterKeyNamed, builtinModulePackage, connectWrittenAs, platformPluginModules } from '../adapters/builtin_modules';
import { mcpDisabledRefusal } from '../adapters/mcp/enabled';
import { listRemoteAdapters } from '../adapters/remote/store';
import { teamAdapterManifestSet, teamAdapterManifests } from '../adapters/team_manifests';
import { teamPluginSet, type ModuleOverride, type TeamPluginSet } from '../adapters/remote/team_plugins';
import { platformPluginSpecNamed, platformPluginSpecs, snapshotPluginSpecs } from './plugin_specs';
import { assembleMovementFileSources, resolverOverSources } from './files';
import {
  adapterInstanceIsWarm,
  introspectAdapterInstanceCached,
  cachedAdapterInstance,
  type CachedAdapterInstance,
} from './instance_cache';
import { deriveCapabilityNote, deriveIdentityNote } from './adapter_notes';
import { normaliseSchemaForAgent } from './agent_schema';
import { landingOf, walkedNodeFrom, type WalkedDescribedNode, type WalkedNode } from './walk';
import { graftGenericLandings } from './generic_landings';
import { narrowForInspection, refineInstanceSchema } from './refinements';
import { getMovementRowByName, listMovementRows } from './store';
import { loadShippedFileByName } from './version_store';
import {
  credentialImportNames,
  instanceSchemaFromDescriptors,
  type AdapterSchemaProjection,
  type CredentialRow,
} from 'movement-engine/public/catalog';
import {
  buildCatalogSnapshot,
  constructionArgsOf,
  needsCredential,
  type CatalogAdapterInput,
} from 'movement-engine/public/catalog';
import { closeDemandOverChains, closeDemandOverWriteVariants, demandSeed } from './demand';
import { onOtherVersions } from './imports_across_versions';
import { MANUAL_ADAPTER_TYPE, MANUAL_SURFACE } from '../adapters/manual';
import { CRON_ADAPTER_TYPE, CRON_SURFACE } from '../adapters/cron';
import { unitInstanceSchema } from '../adapters/unit_surface';

const textList: SchemaFieldType = { kind: 'list', of: 'text' };

/**
 * Thin per-adapter instance schemas for the M3 fixtures. STUBS — an
 * adapter's real position/field surface depends on the constructed
 * credentials (which Attio workspace, which Slack team) and is served by
 * `Adapter.describe()` / `listEntryPoints()` at runtime. These cover
 * exactly what the movement fixtures read and write so the checker can
 * exercise its typed checks; any adapter not listed here instantiates
 * untyped (the checker stays silent for it, by design). `staticCatalogFromManifests`
 * itself is not wired into any live authoring path (tests only), so the
 * slack entry below keeps its pre-message-write-unification `channel`
 * field/writableRoot shape as a synthetic checker surface — it is not a
 * claim about the live Slack write path, which is edge-only (see
 * adapters/slack/write.ts and the real per-team projection tested by
 * movement/__test__/catalog.unit.test.ts).
 */
const THIN_INSTANCE_SCHEMAS: Record<string, InstanceSchema> = {
  slack: {
    positions: {
      message: {
        properties: { text: 'text', ts: 'text', user: 'text', channel: 'text' },
        // `replies` models the unified write-back shape: a reply IS the
        // same message type as the one it replies to (whatsapp/telegram
        // thread posts work the same way) — there is no separate send type.
        edges: {
          // Mirrors the real adapter: a message's files come back in the order
          // the message attached them.
          files: { target: 'file', sequenced: 'document' },
          replies: { target: 'message', writable: true },
        },
      },
      file: {
        properties: { name: 'text', url: 'text', contentType: 'text', data: 'file' },
        edges: {},
      },
    },
    collections: { messages: { target: 'message' } },
    writableRoots: {
      message: {
        fields: { channel: 'text', text: 'text' },
        resultShape: { externalId: 'text', channel: 'text', text: 'text' },
      },
    },
  },
  attio: {
    positions: {
      company: {
        properties: { name: 'text', domains: textList, url: 'text', summary: 'text' },
        edges: {
          investments: { target: 'investment', writable: true },
          portfolio: { target: 'fund', writable: true },
        },
        // Attio deletes an object's records (its describe says so).
        deletable: true,
      },
      person: {
        properties: { name: 'text', email: 'text' },
        edges: {
          company: { target: 'company', writable: true },
          investments: { target: 'investment', writable: true },
        },
        deletable: true,
      },
      investment: { properties: { amount: 'number' }, edges: {} },
      fund: { properties: { name: 'text', vintage: 'text' }, edges: {} },
    },
    collections: { companies: { target: 'company' }, people: { target: 'person' } },
    unions: { record: ['company', 'person'] },
    writableRoots: {
      company: {
        fields: { name: 'text', domains: textList, summary: 'text' },
        resultShape: {
          externalId: 'text',
          url: 'text',
          name: 'text',
          domains: textList,
          summary: 'text',
        },
      },
      person: {
        fields: { name: 'text', email: 'text' },
        resultShape: { externalId: 'text', url: 'text', name: 'text', email: 'text' },
      },
      investment: {
        fields: { amount: 'number' },
        resultShape: { externalId: 'text', url: 'text', amount: 'number' },
      },
      fund: {
        fields: { name: 'text', vintage: 'text' },
        resultShape: { externalId: 'text', url: 'text', name: 'text', vintage: 'text' },
      },
    },
  },
  email: {
    positions: {
      message: {
        properties: { subject: 'text', text: 'text' },
        edges: { files: { target: 'attachment' } },
      },
      attachment: {
        properties: { filename: 'text', contentType: 'text', data: 'file' },
        edges: {},
      },
    },
    collections: { messages: { target: 'message' } },
    writableRoots: {},
  },
};

/** The run host's units, described as a team's catalog describes them, so a
 *  program in a test listens to `manual-[:Invocations]->` as a saved one does. */
const UNIT_SCHEMAS: Record<string, InstanceSchema> = {
  [MANUAL_ADAPTER_TYPE]: unitInstanceSchema(MANUAL_ADAPTER_TYPE, MANUAL_SURFACE),
  [CRON_ADAPTER_TYPE]: unitInstanceSchema(CRON_ADAPTER_TYPE, CRON_SURFACE),
};

/** The plugin modules the platform hosts beside the engine package's bundled
 *  ones, whose declarations every catalog lists. */
const platformModules = (): { modules: ReturnType<typeof platformPluginModules> } => ({ modules: platformPluginModules() });

/** The plugins a team's program under `languageVersion` may call: the
 *  platform's, and the team's own only on the current release, which is the
 *  only one whose checker and engine read them. A team key never displaces a
 *  platform one. */
function pluginSpecsFor(input: { teamPlugins: TeamPluginSet; languageVersion: LanguageVersion | undefined }): Record<string, LegacyPluginSpec> {
  const platform = platformPluginSpecs(platformModules());
  return isCurrent(input.languageVersion ?? LANGUAGE_VERSION) ? { ...input.teamPlugins.specs, ...platform } : platform;
}

const NO_TEAM_PLUGINS: TeamPluginSet = { specs: {}, owners: new Map(), packages: [], skipped: [] };

/** The team's plugins, with a note for each package left out. A listing that
 *  fails leaves them all out, with a note. */
async function teamPluginsNoted(teamId: TeamId, options: { notes: string[]; override?: ModuleOverride }): Promise<TeamPluginSet> {
  let set: TeamPluginSet;
  try {
    set = await teamPluginSet(teamId, options.override !== undefined ? { override: options.override } : {});
  } catch (err) {
    options.notes.push(`team plugins: install listing failed (${err instanceof Error ? err.message : String(err)}) — team plugins absent from this catalog`);
    return NO_TEAM_PLUGINS;
  }
  for (const skipped of set.skipped) {
    switch (skipped.kind) {
      case 'specs-refused':
        options.notes.push(`${skipped.package}: this release can't read its plugin specs (${skipped.reason}); refresh it from its server.`);
        break;
      case 'package-held':
      case 'package-reserved':
      case 'name-taken':
        options.notes.push(`${skipped.package}: module "${skipped.slug}" is left out, because ${skipped.reason}.`);
        break;
      default:
        neverAsAny(skipped.kind);
    }
  }
  return set;
}

/** What the checker reads of a module's listens, off its manifest alone, as
 *  the engine's own snapshot projects it: whether anything can fire, what an
 *  author is told to expect, the re-send window, and how a 0.12 settings
 *  listen is rewritten onto an edge. */
function listenVocabularyOf(manifest: AdapterManifest): Pick<AdapterSpec, 'canFire' | 'triggerExpectation' | 'resendWindowSeconds' | 'listenSettingsBecome' | 'listensLimitedBefore'> {
  return {
    ...((manifest.supportedTriggers ?? []).length > 0 ? { canFire: true } : {}),
    ...(manifest.triggerExpectation !== undefined ? { triggerExpectation: manifest.triggerExpectation } : {}),
    ...(manifest.resendWindowSeconds !== undefined ? { resendWindowSeconds: manifest.resendWindowSeconds } : {}),
    ...(manifest.listenSettingsBecome !== undefined ? { listenSettingsBecome: manifest.listenSettingsBecome } : {}),
    ...(manifest.listensLimitedBefore !== undefined ? { listensLimitedBefore: manifest.listensLimitedBefore } : {}),
  };
}

/** The package a manifest's module is installed from, which a program's
 *  `connect` names it by. A remote install never shares a built-in's key
 *  (`remote/slugs`), so the key alone tells. */
function packageOf(manifest: AdapterManifest): Pick<AdapterSpec, 'package'> {
  const installedFrom = builtinModulePackage(manifest.adapterType);
  return installedFrom !== undefined ? { package: installedFrom } : {};
}

/** What `source` constructs, each by its adapter's key: a `connect` names a
 *  module installed from a package by that package (``connect `@lf/slack` ``). */
export function constructionsOf(source: string): ConstructionRef[] {
  return referencedConstructions(source).map((ref) => ({ ...ref, adapter: adapterKeyNamed(ref.adapter) }));
}

/**
 * A real `Catalog` over the host's static registries. Adapter existence
 * and construction arguments come from the manifests; plugins from the
 * engine package's plugin declarations. Credentials and the kg ontology are injected by
 * the caller (they are per-team data — see module header).
 */
export function staticCatalogFromManifests(
  options: {
    /** Workspace credentials by import name — `{ acme_main: { adapter: 'attio' } }`. */
    credentials?: Record<string, CredentialSpec>;
    /** Per-adapter instance schemas, overlaying the thin fixtures above. Keyed
     *  by SLUG, so the knowledge graph (`kg`) is supplied exactly the way any
     *  other adapter is. */
    instanceSchemas?: Record<string, InstanceSchema>;
  } = {},
): Catalog {
  const manifests = indexManifestsByName(listAdapterManifests());

  return {
    adapter(name): AdapterSpec | undefined {
      const manifest = manifests.get(name);
      if (!manifest) return undefined;
      return {
        ...packageOf(manifest),
        constructionArgs: constructionArgsOf(manifest),
        ...listenVocabularyOf(manifest),
      };
    },
    credential(name): CredentialSpec | undefined {
      return options.credentials?.[name];
    },
    credentialNames(): string[] {
      return Object.keys(options.credentials ?? {});
    },
    plugin(name): PluginSpec | undefined {
      return platformPluginSpecNamed(name, platformModules());
    },
    pluginNames: () => Object.keys(platformPluginSpecs(platformModules())),
    instantiate(adapterName): InstanceSchema | undefined {
      // STUB — construction arguments are ignored; see module header for
      // the real per-credential seam.
      const schema = options.instanceSchemas?.[adapterName] ?? THIN_INSTANCE_SCHEMAS[adapterName];
      if (schema === undefined) return UNIT_SCHEMAS[adapterName];
      // These fixtures stand opposite FAKE adapters, and a fake declares the
      // permissive runtime capabilities — inline edge properties included. So
      // the fixture says so too, or the checker calls a name a mistake that
      // the adapter under test answers at run time. The real per-credential
      // projection reads the capability off the adapter itself
      // (`instance_cache`), where it is a fact rather than a fixture.
      return { ...schema, edgesCarryProperties: true };
    },
  };
}

/**
 * A catalog over the static manifests, as the snapshot the engine takes:
 * every manifest adapter and registered plugin, read through `catalog` —
 * `staticCatalogFromManifests`, or a fixture wrapping it. The catalog's
 * credentials come along via its `credentialNames()`.
 */
export function snapshotOverManifests(catalog: Catalog): CatalogSnapshot {
  const snapshot = catalogSnapshotOf(catalog, {
    adapters: listAdapterManifests().map((m) => m.adapterType),
    plugins: Object.keys(platformPluginSpecs(platformModules())),
  });
  return { ...snapshot, plugins: snapshotPluginSpecs(snapshot.plugins) };
}

/** `staticCatalogFromManifests`, as the snapshot the engine takes. */
export function staticCatalogSnapshot(
  options: Parameters<typeof staticCatalogFromManifests>[0] = {},
): CatalogSnapshot {
  return snapshotOverManifests(staticCatalogFromManifests(options));
}

// ═══════════════════════════════════════════════════════════════════════════
// M5 — the per-team catalog (real instance schemas, real credentials). The
// pure projection helpers (descriptors → InstanceSchema,
// credential rows → import names) live in
// `schema_projection.ts` so the unit suite exercises them without this
// module's registry/DB import graph; re-exported here for callers.
// ═══════════════════════════════════════════════════════════════════════════

export {
  importIdentifier,
  fieldTypeFromDescriptor,
  instanceSchemaFromDescriptors,
  credentialImportNames,
} from 'movement-engine/public/catalog';
export type { AdapterSchemaProjection } from 'movement-engine/public/catalog';

// ── Team catalog assembly (I/O) ─────────────────────────────────────────────

/** One constructed instance's schema, keyed as the snapshot keys it. */
export interface InstanceSchemaEntry {
  adapter: string;
  /** The credential IMPORT name as authored; absent for credential-free adapters. */
  credentialName?: string;
  /** `entryPositionKeyOf` — `''` is the meta position. */
  positionKey: string;
  schema: InstanceSchema;
  notes: string[];
}

export interface TeamMovementCatalog {
  catalog: Catalog;
  /** Imported credential name → `external_service_credentials.id`. */
  resolveCredentialId: (name: string) => string | undefined;
  /** Credential name → credential row, for reporting/UX. */
  credentialsByName: ReturnType<typeof credentialImportNames>;
  /**
   * File-import resolution (`import { … } from "<file>"`) against the
   * team's saved movement rows by name — the transitive closure reachable
   * from `options.source` is prefetched (see ./files.ts), so the same
   * synchronous resolver serves checkProgram and runMovement.
   */
  resolveFile: ResolveFile;
  /** Honest gaps hit while assembling (adapters skipped, collisions, …). */
  notes: string[];
  /**
   * The values each entry-position arg can take, by adapter → credential import
   * name (`''` = credential-free) → arg name. Snapshot-shaped, for the same
   * reason as `instanceSchemas`: the editor checks against a serialized catalog
   * and can only key on the import name.
   */
  positionArgOptions: Record<string, Record<string, Record<string, string[]>>>;
  /**
   * The introspected instance schemas, addressed the way a SNAPSHOT keys them:
   * by the credential IMPORT NAME the program wrote and the entry position its
   * construction pinned — not by credential id.
   *
   * This is what lets a serialized snapshot carry everything the live catalog
   * knows, so the editor checks against the compiler's own answer instead of a
   * thinner one assembled its own way. One entry per DISTINCT instance the
   * source constructs; a pair whose introspection failed is absent (rather than
   * present with some other instance's surface).
   */
  instanceSchemas: InstanceSchemaEntry[];
  /** Structured gaps: every referenced adapter this catalog could NOT type,
   *  either because introspecting it FAILED (unreachable / needs-secret /
   *  mid-redeploy) or because its construction's credential did not resolve.
   *  Both leave the instance untyped and the checker silent about it, so both
   *  belong here. This is the `unverified` signal — distinct from a check
   *  error (`invalid`) — so a consumer never has to parse `notes` strings.
   *  See plans/2026-07-13-movement-validity-lifecycle. */
  gaps: CatalogGap[];
  /** Each file the source's imports reach that is pinned to another language
   *  version than the source, by path, with its pin. A library is imported
   *  only by programs on its own version, so these are kept out of the
   *  resolver and the run snapshot: never read under the source's version,
   *  never run in it (`importsAcrossVersions` in ./imports_across_versions.ts
   *  reports them). */
  importsAcrossVersions?: ReadonlyMap<string, LanguageVersion>;
  /** What this assembly cost, for the authoring-latency log (./timing.ts).
   *  Absent on a hand-built catalog — only the live assembly pays anything. */
  cost?: CatalogAssemblyCost;
  /** The snapshot a run of the source would check and run against, from
   *  this same assembly (`runCatalogSnapshotForTeam`): what a validation
   *  checks against when the source's version runs on the Rust engine, so
   *  its verdict is the run's. Absent on a hand-built catalog, which a
   *  validation then checks with the TypeScript checker. */
  runSnapshot?: () => CatalogSnapshot;
}

/**
 * The catalog step's own explanation of its wall clock: how many instances it
 * introspected, how many of those were already warm in the 20s instance cache,
 * and how deep the demand loop went (each round is another describe wave over
 * the adapter, so rounds multiply the network cost of a pair).
 */
export interface CatalogAssemblyCost {
  /** (adapter, credential) pairs the source constructs. */
  pairs: number;
  /** Extra instances built for an entry position (`spreadsheet:`-style args). */
  positionedPairs: number;
  /** Pairs whose instance was already live in the cache when we started. */
  warmPairs: number;
  /** The deepest demand loop any pair ran (capped at 8 by the loop itself). */
  demandRounds: number;
}

/** A referenced adapter this catalog could not type — so nothing schema-shaped
 *  about that instance was checked. */
export interface CatalogGap {
  adapter: string;
  detail: string;
}

/** One (adapter, credential row) pairing to introspect. */
interface IntrospectionPair {
  slug: string;
  credentialsId?: string;
}

/**
 * The pairs the compile/catalog assembly should introspect.
 *
 * With `instances` (what the program and its imported library files name:
 * `namedInstances`), only those (adapter, credential) pairs; without them,
 * every credential of every manifest (the full-workspace sweep, kept for the
 * dev CLI's `catalog` dump).
 *
 * A referenced construction whose credential does NOT resolve records a
 * `gap` as well as a note: its instance is untyped, and an untyped instance
 * silences every schema-typed check downstream of it. See the gap push below.
 */
function introspectionPairs(input: {
  instances?: ConstructionRef[];
  gaps: CatalogGap[];
  manifests: ReturnType<typeof listAdapterManifests>;
  credentialRows: CredentialRow[];
  credentialsByName: ReturnType<typeof credentialImportNames>;
  notes: string[];
}): IntrospectionPair[] {
  const { manifests, credentialRows, credentialsByName, notes, gaps } = input;
  const manifestBySlug = indexManifestsByName(manifests);

  if (input.instances === undefined) {
    const pairs: IntrospectionPair[] = [];
    for (const manifest of manifests) {
      const slug = manifest.adapterType;
      const credentialIds = manifest.requiredCredentialType
        ? credentialRows.filter((r) => r.type === manifest.requiredCredentialType).map((r) => r.id)
        : [undefined];
      if (credentialIds.length === 0) {
        notes.push(
          `${slug}: no ${manifest.requiredCredentialType} credential on this team — instance untyped`,
        );
        continue;
      }
      for (const credentialsId of credentialIds) {
        pairs.push({ slug, ...(credentialsId !== undefined ? { credentialsId } : {}) });
      }
    }
    return pairs;
  }

  const pairs: IntrospectionPair[] = [];
  const seen = new Set<string>();
  const configurationGapsSeen = new Set<string>();
  for (const ref of input.instances) {
    const manifest = manifestBySlug.get(ref.adapter);
    if (!manifest) continue; // not an adapter — the checker reports it
    // Something the DEPLOYMENT owes this adapter and hasn't supplied (email's
    // inbound address). The instance still types — the schema is knowable
    // without it — but nothing will ever reach the movement, so the author is
    // told rather than left with an automation that silently never fires.
    if (manifest.configurationGap !== undefined && !configurationGapsSeen.has(ref.adapter)) {
      configurationGapsSeen.add(ref.adapter);
      gaps.push({ adapter: ref.adapter, detail: manifest.configurationGap });
      notes.push(`${ref.adapter}: ${manifest.configurationGap}`);
    }
    if (!needsCredential(manifest)) {
      const key = `${ref.adapter}::`;
      if (!seen.has(key)) {
        seen.add(key);
        pairs.push({ slug: ref.adapter });
      }
      continue;
    }
    const row = ref.credential !== undefined ? credentialsByName[ref.credential] : undefined;
    if (!row || !row.adapters.includes(ref.adapter)) {
      // Missing/unknown/mismatched credential ⇒ the instance stays UNTYPED,
      // and an untyped instance silences every schema-typed check hanging off
      // it (field names, edge names, write shapes — checker/check.ts's
      // `instanceRefOf` returns undefined and each of those checks returns
      // early). The checker does independently error on a name it cannot
      // resolve, but that made the guarantee a COINCIDENCE of two resolvers
      // agreeing rather than a property of the catalog: any divergence
      // between `referencedConstructions`' reading of the credential name and
      // the checker's `importedCredentialName` yields a movement assessed
      // `valid` with nothing checked. So the untypedness is recorded as a
      // GAP — the same `unverified` signal an introspection failure raises —
      // and validity can never come back clean on an unchecked instance.
      const detail =
        ref.credential === undefined
          ? `the construction names no connection`
          : !row
            ? `no connection named '${ref.credential}'`
            : `'${ref.credential}' is a ${row.adapters.join(', ')} connection, not a ${ref.adapter} one`;
      gaps.push({ adapter: ref.adapter, detail });
      notes.push(
        `${ref.adapter}: construction credential unresolved (${detail}) — instance untyped`,
      );
      continue;
    }
    const key = `${ref.adapter}::${row.id}`;
    if (!seen.has(key)) {
      seen.add(key);
      pairs.push({ slug: ref.adapter, credentialsId: row.id });
    }
  }
  return pairs;
}

/**
 * The instances `sources` name: what they construct (`referencedConstructions`,
 * the same detection the editor streams schemas with) and, when one is read
 * under a release pin, the run host's units (`manual`, `cron`). A unit is
 * connected in every such file with no construction to detect, so `listen to
 * manual fire go` reads `go.Text` off an instance only this adds; a legacy id
 * has no units. A file binding the unit's name constructs its own instance,
 * found by the scan as any other.
 */
function namedInstances(input: {
  sources: string[];
  unitsInScope: boolean;
  manifestBySlug: ReturnType<typeof indexManifestsByName>;
}): ConstructionRef[] {
  const constructed = input.sources.flatMap(constructionsOf);
  if (!input.unitsInScope) return constructed;
  const units = RUN_HOST_UNITS.filter((unit) => {
    const manifest = input.manifestBySlug.get(unit);
    return manifest !== undefined && !needsCredential(manifest);
  }).map((unit): ConstructionRef => ({ adapter: unit }));
  return [...constructed, ...units];
}

/**
 * The REAL compile-time catalog for one team (M5).
 *
 *   - adapters + construction args: static manifests (as the static catalog);
 *   - credentials: `external_service_credentials` rows, keyed by the
 *     identifier-safe projection of the row's user-facing `name`;
 *   - instance schemas: real `listEntryPoints()`/`describe()` introspection
 *     per (adapter, credential) pair — prefetched (TTL-cached, see
 *     ./instance_cache.ts) because the checker's `instantiate` is
 *     synchronous. Pass `options.source` to introspect ONLY the pairs the
 *     program constructs (the saveMovement/provision path); omit it for
 *     the full-workspace sweep. Adapters whose required credential the
 *     team doesn't hold (or whose introspection throws) instantiate
 *     untyped — the checker stays silent for them, by design;
 *   - plugins: the engine package's plugin declarations.
 */
/** Unwrap a raw string-literal construction-arg value (`'"Pipeline"'` →
 *  `Pipeline`). A non-string-literal raw passes through trimmed. */
function unquoteArg(raw: string): string {
  const t = raw.trim();
  if (t.length >= 2 && t.startsWith('"') && t.endsWith('"')) {
    return t.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return t;
}

/** The entry-position values an instance was constructed with (unquoted), keyed
 *  by position-arg name. Empty ⇒ the default (meta) position. Exported for the
 *  provision path — resolving a listen's address reads the SAME values off the
 *  same construction args, so the two cannot disagree about where an instance
 *  is positioned. */
export function positionArgValues(
  manifest: Pick<AdapterManifest, 'positionArgs'>,
  rawArgs: Record<string, string> | undefined,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pa of manifest.positionArgs ?? []) {
    const raw = rawArgs?.[pa.name];
    if (raw !== undefined && raw !== '') out[pa.name] = unquoteArg(raw);
  }
  return out;
}

/**
 * Stable key for the node an instance's cursor starts at — `entryPositionKeyOf`,
 * the language's own derivation, applied to the manifest's construction
 * signature. Empty ⇒ the meta position.
 *
 * Deliberately NOT a second implementation. The checker keys snapshot schemas by
 * this same string, so a host that derived it its own way could disagree with
 * the checker about which node a construction stands at — and the symptom of
 * that disagreement is every positioned lookup silently missing, which is
 * exactly the bug this replaced.
 */
function positionKeyForManifest(
  manifest: Pick<AdapterManifest, 'requiredCredentialType' | 'positionArgs'>,
  rawArgs: Record<string, string> | undefined,
): string {
  return entryPositionKeyOf({ constructionArgs: constructionArgsOf(manifest) }, rawArgs);
}


/** The value an entry-position collection member is named by — what the author
 *  types as the arg value. The shared member-labelling convention
 *  (`positionLabel`): prefers a Title/Name field, else the first string. */
function optionLabelOf(pos: Position): string | undefined {
  return positionLabel(pos);
}

export async function movementCatalogForTeam(
  teamId: TeamId,
  options: TeamCatalogOptions,
): Promise<TeamMovementCatalog> {
  const assembled = await assembleTeamCatalog(teamId, options);
  return { ...assembled.catalog, runSnapshot: () => runSnapshotOf(assembled, options).snapshot };
}

interface TeamCatalogOptions {
  /** Which connections the catalog holds. */
  audience: CatalogAudience;
  /** When given, introspect only the (adapter, credential) pairs this
   *  program constructs instead of the whole workspace. */
  source?: string;
  /**
   * Scope the source-less sweep's per-type describes. `[]` describes NOTHING
   * — the entry lists still come back, which is all a caller needs when it
   * cannot type-check anyway (the parse-error fallback in `authoring.ts`).
   *
   * Without this the only way to assemble a catalog for unparseable source
   * was to fetch every type of every connected system, i.e. load the whole
   * graph to report a missing bracket.
   *
   */
  types?: readonly string[];
  /** `source`'s language-version pin — absent means the current version, as
   *  for an entry point given none. */
  languageVersion?: LanguageVersion;
  /** Which text `source`'s file imports resolve to; absent means `live`. */
  imports?: ImportText;
  /** `source`'s own pin, when it is checked for a move up to
   *  `languageVersion`. A library on that pin's version moves with it (an
   *  upgrade moves the import group together), so it is read under
   *  `languageVersion` rather than refused as an import across versions. */
  upgradingFrom?: LanguageVersion;
  /** The import group's members already checked for the move, by name, as
   *  they will be once moved: an import of one resolves to this text, not the
   *  saved one. */
  movingWith?: ReadonlyMap<string, ImportedFile>;
  /** One of the team's modules read as if its manifest were this one (or
   *  removed): what a refresh or a removal would do to the team's programs. */
  moduleOverride?: ModuleOverride;
}

/** An imported file's text and the pin it is read under. */
export interface ImportedFile {
  source: string;
  languageVersion: LanguageVersion;
}

/**
 * Which text an imported file resolves to. A firing imports what shipped (the
 * file's current version), so an unconfirmed edit of a library changes nothing
 * that runs. The editor, its checks and its test run import the live text: the
 * drafts being edited. A file that never shipped has no text a firing can
 * import, so the import is unresolved and the run fails loud.
 */
export type ImportText = 'shipped' | 'live';

async function loadImportedFile(input: {
  teamId: TeamId;
  path: string;
  imports: ImportText;
}): Promise<{ source: string; languageVersion: LanguageVersion } | null> {
  const teamId = input.teamId as unknown as string;
  switch (input.imports) {
    case 'shipped':
      return loadShippedFileByName({ teamId, name: input.path });
    case 'live': {
      const row = await getMovementRowByName({ teamId, name: input.path });
      return row === null ? null : { source: row.source, languageVersion: row.languageVersion };
    }
    default:
      return neverAsAny(input.imports);
  }
}

/** The compile catalog plus the pieces it was assembled from, so the run-path
 *  snapshot reuses them instead of loading them a second time. */
interface AssembledTeamCatalog {
  catalog: TeamMovementCatalog;
  manifests: AdapterManifest[];
  credentialRows: CredentialRow[];
  /** The import closure of `options.source` (every saved file without one). */
  fileSources: Map<string, string>;
  teamPlugins: TeamPluginSet;
}

async function assembleTeamCatalog(
  teamId: TeamId,
  options: TeamCatalogOptions,
): Promise<AssembledTeamCatalog> {
  const notes: string[] = [];
  const gaps: CatalogGap[] = [];

  // A check under a module override reads its adapters fresh: the instance
  // cache holds them as the module is stored.
  const adapterInstance = (input: Parameters<typeof cachedAdapterInstance>[0]) =>
    cachedAdapterInstance({
      ...input,
      ...(options.moduleOverride !== undefined ? { uncached: true, moduleOverride: options.moduleOverride } : {}),
    });
  const override = options.moduleOverride !== undefined ? { override: options.moduleOverride } : {};
  const { manifests } = await teamAdapterManifestSet(teamId, { notes, ...override });
  const teamPlugins = await teamPluginsNoted(teamId, { notes, ...override });
  const plugins = pluginSpecsFor({ teamPlugins, languageVersion: options.languageVersion });
  const manifestBySlug = indexManifestsByName(manifests);

  let credentialRows = await loadCredentialRows(teamId, options.audience);
  let credentialsByName = credentialImportNames({ rows: credentialRows, manifests });

  // File-import closure: libraries construct their OWN instances, so their
  // (adapter, credential) pairs join the referenced set, and the resolver
  // over the prefetched sources serves checkProgram/compile/runMovement.
  // Each file's language-version pin, beside its source: the pre-scan reads a
  // file as the version it was saved under.
  const filePins = new Map<string, LanguageVersion>();
  const importsAcrossVersions = new Map<string, LanguageVersion>();
  const rootPin = options.languageVersion ?? LANGUAGE_VERSION;
  const fileSources =
    options.source !== undefined
      ? await assembleMovementFileSources({
          rootSource: options.source,
          load: async (path) => {
            const file =
              options.movingWith?.get(path) ?? (await loadImportedFile({ teamId, path, imports: options.imports ?? 'live' }));
            if (file === null) return null;
            const movesWithRoot = options.upgradingFrom !== undefined && !onOtherVersions(options.upgradingFrom, file.languageVersion);
            if (onOtherVersions(rootPin, file.languageVersion) && !movesWithRoot) {
              importsAcrossVersions.set(path, file.languageVersion);
              return null;
            }
            filePins.set(path, file.languageVersion);
            return file.source;
          },
        })
      : await allTeamMovementSources(teamId, { pin: rootPin, pins: filePins });
  const resolveFile = resolverOverSources(fileSources);
  const person = options.audience.for;
  if (options.source !== undefined && person !== 'run' && fileSources.size > 0) {
    credentialRows = await withConnectionsOfLibraries({
      teamId,
      manifests,
      usable: credentialRows,
      rootSource: options.source,
      libraries: fileSources,
      principal: person,
    });
    credentialsByName = credentialImportNames({ rows: credentialRows, manifests });
  }

  const schemaByAdapterAndCred = new Map<string, AdapterSchemaProjection>();
  // Keyed by (adapter, credential, ENTRY POSITION) — the position (from the
  // `spreadsheet:`-style construction arg) picks a different node, so a
  // positioned instance is a distinct schema from the meta-position one.
  const schemaKey = (slug: string, credentialsId?: string, posKey = '') =>
    `${slug}::${credentialsId ?? ''}::${posKey}`;

  const scanSources =
    options.source !== undefined ? [options.source, ...fileSources.values()] : [...fileSources.values()];
  const instances = namedInstances({
    sources: scanSources,
    unitsInScope:
      options.source !== undefined &&
      [options.languageVersion ?? LANGUAGE_VERSION, ...filePins.values()].some(
        (pin) => !isLegacyLanguageVersion(pin),
      ),
    manifestBySlug,
  });

  const pairs = introspectionPairs({
    ...(options.source !== undefined ? { instances } : {}),
    manifests,
    credentialRows,
    credentialsByName,
    notes,
    gaps,
  });

  // Sampled BEFORE anything introspects, so it reports what this call FOUND
  // rather than what it leaves behind.
  const warmPairs = pairs.filter(({ slug, credentialsId }) =>
    adapterInstanceIsWarm({
      adapterType: slug,
      teamId,
      ...(credentialsId !== undefined ? { credentialsId } : {}),
    }),
  ).length;
  let demandRounds = 0;

  // The pre-scan feeding both halves of position-aware compilation: the
  // demand set (which types to describe) and the selectors (which positions
  // to refine).
  const pinnedOf = (languageVersion: LanguageVersion | undefined) =>
    languageVersion !== undefined ? { languageVersion } : undefined;
  // Each chain's pin, so a write body is read under its own program's version.
  const chainPins = new Map<InstanceChain, LanguageVersion>();
  const scanPinned = (source: string, languageVersion: LanguageVersion | undefined) => {
    const chains = scanInstanceChains(source, pinnedOf(languageVersion)).map((chain) => ({ ...chain, adapter: adapterKeyNamed(chain.adapter) }));
    for (const chain of chains) chainPins.set(chain, languageVersion ?? LANGUAGE_VERSION);
    return chains;
  };
  const pinOf = (chain: InstanceChain) => chainPins.get(chain) ?? LANGUAGE_VERSION;
  const allChains = [
    ...(options.source !== undefined ? scanPinned(options.source, options.languageVersion) : []),
    ...[...fileSources].flatMap(([path, source]) => scanPinned(source, filePins.get(path))),
  ];
  const chainsForKey = (key: string) =>
    allChains.filter((chain) => {
      const credentialsId =
        chain.credential !== undefined ? credentialsByName[chain.credential]?.id : undefined;
      return schemaKey(chain.adapter, credentialsId) === key;
    });
  // Everything network-backed happens here, in parallel, each pairing
  // isolated by its own catch (a broken adapter leaves that instance
  // untyped instead of failing the catalog).
  //
  // With a source in hand the introspection is DEMAND-SCOPED: describe only
  // the types the program names (`demandSeed`) plus the recursive closure
  // along its traversal paths (`closeDemandOverChains`), iterating because a
  // hop's target only becomes known once its parent is described. The
  // projection always gets the FULL entry list, so collections stay complete
  // and a type nobody demanded projects `undescribed` — "nobody looked", which
  // the checker reports at the USE (`MOV_UNDESCRIBED_POSITION`), NOT as an open
  // door. It does not project OPEN and the checker does not stay silent; that
  // was the pre-layer-8 behaviour, retired as a measured bug because "I haven't
  // looked" and "anything goes" are different facts. The no-source sweep keeps
  // the full surface.
  const instanceByKey = new Map<string, CachedAdapterInstance>();
  await Promise.all(
    pairs.map(async ({ slug, credentialsId }) => {
      try {
        const key = schemaKey(slug, credentialsId);
        const base = {
          adapterType: slug,
          teamId,
          audience: options.audience,
          ...(credentialsId !== undefined ? { credentialsId } : {}),
        };
        let instance: CachedAdapterInstance;
        let projection: AdapterSchemaProjection;
        if (options.source === undefined) {
          instance = await adapterInstance({
            ...base,
            ...(options.types !== undefined ? { types: options.types } : {}),
          });
          projection = instance.projection;
        } else {
          instance = await adapterInstance({ ...base, types: [] });
          const supportsInPlaceUpdate =
            manifestBySlug.get(slug)?.methods?.includes('updateRecord') ?? false;
          const chains = chainsForKey(key);
          const demanded = demandSeed({ entries: instance.rawEntries, sources: scanSources });
          const typeIdByName = new Map(instance.rawEntries.map((e) => [e.displayName, e.typeId]));
          projection = instanceSchemaFromDescriptors({
            adapterType: slug,
            entries: instance.rawEntries,
            descriptors: new Map(),
            ...(instance.metaDescriptor !== null
              ? { metaDescriptor: instance.metaDescriptor }
              : {}),
            supportsInPlaceUpdate,
            lazilyWalked: instance.lazilySurfaced,
          });
          for (let round = 0; round < 8; round++) {
            demandRounds = Math.max(demandRounds, round + 1);
            instance = await adapterInstance({ ...base, types: [...demanded] });
            // The types the demand round REACHED by traversal — described, but
            // not published off the meta node (a Sheets table behind its
            // spreadsheet). The instance describes them (`reached` in
            // instance_cache.ts); without threading them through here their
            // descriptors never attach to the reachability-derived position and
            // the checker sees the hop landing as `undescribed` — erroring on
            // every field read over a walked-to collection.
            const publishedTypeIds = new Set(instance.rawEntries.map((e) => e.typeId));
            const reached = instance.introspection.entries.filter(
              (e) => !publishedTypeIds.has(e.typeId),
            );
            projection = instanceSchemaFromDescriptors({
              adapterType: slug,
              entries: instance.rawEntries,
              ...(reached.length > 0 ? { reached } : {}),
              descriptors: instance.introspection.descriptors,
              ...(instance.metaDescriptor !== null
                ? { metaDescriptor: instance.metaDescriptor }
                : {}),
              supportsInPlaceUpdate,
              lazilyWalked: instance.lazilySurfaced,
            });
            const touched = closeDemandOverChains({ schema: projection.schema, chains });
            // …plus the variant types of every discriminated write we've now
            // described. They are named by a LITERAL in the body, never by a
            // type name, so nothing textual or traversal-based reaches them.
            for (const name of closeDemandOverWriteVariants(instance.introspection.descriptors)) {
              touched.add(name);
            }
            let grew = false;
            for (const name of touched) {
              const typeId = typeIdByName.get(name);
              // A name the meta node doesn't publish, whose position is already
              // fully described, is one the HOST made (a refined member, walked
              // and grafted). Demand exists to fill gaps and these have none —
              // so demanding them asks the adapter to describe a name it has
              // never heard of, and a container-shaped adapter answers that by
              // resolving the name across the WHOLE WORKSPACE: a `listTables` per base, the
              // 1+N this model exists to kill. Reached by chasing a type that
              // was already in our hands.
              if (typeId === undefined) {
                const position = projection.schema.positions[name];
                if (position !== undefined && !surfaceNotEnumerated(position)) continue;
              }
              const demand = typeId ?? name;
              if (!demanded.has(demand)) {
                demanded.add(demand);
                grew = true;
              }
            }
            if (!grew) break;
          }
        }
        schemaByAdapterAndCred.set(key, projection);
        instanceByKey.set(key, instance);
        notes.push(...projection.notes);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        gaps.push({ adapter: slug, detail });
        notes.push(`${slug}: introspection failed (${detail}) — instance untyped`);
      }
    }),
  );

  // Position-aware narrowing: resolve the program's decidable selections
  // (`-[s:Type WHERE \`Field\` == "literal"]->`) by WALKING to the type each
  // selector names, and graft the refined positions into a copy of the
  // instance's schema, so the checker binds those aliases to the POSITION's
  // actual surface. Sequential per instance (a chain may step through a refinement
  // an earlier chain grafted); instances refine independently in parallel.
  await Promise.all(
    [...instanceByKey].map(async ([key, instance]) => {
      const chains = chainsForKey(key);
      if (chains.length === 0) return;
      const projection = schemaByAdapterAndCred.get(key);
      if (!projection) return;
      const refined = await refineInstanceSchema({
        instance: {
          adapterType: chains[0].adapter,
          schema: projection.schema,
          entryPoints: instance.entryPoints,
          describeType: instance.describeType,
          membersOf: instance.membersOf,
          rootMembers: instance.rootMembers,
          describeLanding: instance.describeLanding,
        },
        chains,
      });
      notes.push(...refined.notes);
      if (refined.schema !== projection.schema) {
        schemaByAdapterAndCred.set(key, { ...projection, schema: refined.schema });
      }
    }),
  );

  // Construction-site landings: the refinements pass's other half. Where a WHERE
  // selects a position, a write BODY can decide a landing TYPE — an ask's
  // `Response` is generic over the very `Options` that ask offered — so resolve
  // each write's literals and graft the synthesized position under the key the
  // checker looks it up by. Purely type-space and purely local (no describe, no
  // network), so it runs after refinements over the same chains.
  for (const [key, instance] of instanceByKey) {
    const chains = chainsForKey(key);
    if (chains.length === 0) continue;
    const projection = schemaByAdapterAndCred.get(key);
    if (!projection) continue;
    let schema = projection.schema;
    for (const languageVersion of new Set(chains.map(pinOf))) {
      schema = graftGenericLandings({
        instance: { adapterType: instance.adapter.adapterType, schema, entryPoints: instance.entryPoints },
        chains: chains.filter((chain) => pinOf(chain) === languageVersion),
        languageVersion,
      }).schema;
    }
    if (schema !== projection.schema) {
      schemaByAdapterAndCred.set(key, { ...projection, schema });
    }
  }

  // Entry-position ARG OPTIONS (the enum the checker warns against): the
  // members of each position arg's meta-node collection, per (adapter,
  // credential). Fetched off the BASE (meta-position) instance's `getRelated`.
  const argOptions = new Map<string, string[]>();
  await Promise.all(
    [...instanceByKey.entries()].map(async ([key, instance]) => {
      const [slug = '', credId = ''] = key.split('::');
      const manifest = manifestBySlug.get(slug);
      if (!manifest?.positionArgs?.length) return;
      for (const pa of manifest.positionArgs) {
        try {
          const related = await instance.adapter.getRelated({
            position: makeMetaPosition(slug),
            fieldId: pa.optionsFrom,
            direction: 'outgoing',
          });
          const opts = related
            .map((r) => optionLabelOf(r.position))
            .filter((s): s is string => s !== undefined);
          argOptions.set(`${slug}::${credId}::${pa.name}`, opts);
        } catch {
          // Leave unset — the checker then skips the warn (never mis-warns).
        }
      }
    }),
  );

  // Entry-position schemas: a construction with a `spreadsheet:`-style arg
  // starts the cursor at that node, so its schema is the node's edges (the
  // sheet's leaves as roots), NOT the meta position's. Introspect one per
  // distinct (adapter, credential, position) the program constructs — the
  // instance is built POSITIONED (constructionArgs flow to the adapter), so its
  // projection already reflects the entry node.
  const positionedTargets = new Map<
    string,
    { slug: string; credentialsId?: string; constructionArgs: Record<string, string>; posKey: string }
  >();
  // Driven by CONSTRUCTIONS, not chains. An entry position belongs to the
  // construction, not to whether anything walks from it: a movement can name a
  // positioned instance purely in a parameter type
  // (`movement m(x: <at-[:`Sales CRM — Deals`]->>)`) and never traverse it — which
  // is the ordinary shape of a listen-driven movement. Keying off chains
  // introspected such an instance UNPOSITIONED, so `instantiate` fell through
  // to the meta-position schema and the parameter's type didn't resolve.
  for (const ref of scanSources.flatMap(constructionsOf)) {
    const manifest = manifestBySlug.get(ref.adapter);
    if (!manifest) continue;
    const values = positionArgValues(manifest, ref.constructionArgs);
    if (Object.keys(values).length === 0) continue; // default position — base pair covers it
    const credentialsId =
      ref.credential !== undefined ? credentialsByName[ref.credential]?.id : undefined;
    const posKey = positionKeyForManifest(manifest, ref.constructionArgs);
    const key = schemaKey(ref.adapter, credentialsId, posKey);
    if (!positionedTargets.has(key)) {
      positionedTargets.set(key, { slug: ref.adapter, credentialsId, constructionArgs: values, posKey });
    }
  }
  await Promise.all(
    [...positionedTargets.values()].map(async (t) => {
      try {
        const positionedBase = {
          adapterType: t.slug,
          teamId,
          audience: options.audience,
          ...(t.credentialsId !== undefined ? { credentialsId: t.credentialsId } : {}),
          constructionArgs: t.constructionArgs,
        };
        const supportsInPlaceUpdate =
          manifestBySlug.get(t.slug)?.methods?.includes('updateRecord') ?? false;
        // With a source in hand NOTHING is described until the program asks for
        // it: `types: []` is the demand set before any demand, and an empty
        // demand means nothing, never everything.
        //
        // Taking the instance unscoped first let an empty demand fall through
        // to the full surface. That was harmless only for as long as every
        // adapter carrying `positionArgs` happened also to be container-shaped
        // (airtable and google_sheets are the only two, and remote manifests
        // cannot declare position args), because the cache refuses a
        // full-surface describe there anyway. A coincidence between two facts
        // is not a guarantee about either, and this one expires the moment the
        // eager surface is deleted.
        let instance = await adapterInstance({
          ...positionedBase,
          ...(options.source !== undefined ? { types: [] } : {}),
        });
        // A `types: []` instance projects from an EMPTY entry list, so the
        // projection is built here from `rawEntries` — the always-enumerated
        // cheap half — exactly as the unpositioned demand-scoped path does.
        let projection =
          options.source === undefined
            ? instance.projection
            : instanceSchemaFromDescriptors({
                adapterType: t.slug,
                entries: instance.rawEntries,
                descriptors: new Map(),
                ...(instance.metaDescriptor !== null
                  ? { metaDescriptor: instance.metaDescriptor }
                  : {}),
                supportsInPlaceUpdate,
                lazilyWalked: instance.lazilySurfaced,
              });
        // With a source in hand, describe the positioned entries the program
        // NAMES. An unscoped instance of a lazily-walked adapter deliberately
        // describes NOTHING (the full surface is the fan-out the walk model
        // kills), which left every positioned root — a Sheets table on a
        // `spreadsheet:` instance — projecting `undescribed` and the checker
        // erroring on its every field read. One seed round suffices: an entry
        // position's roots are its container's own leaves, so the program
        // names them verbatim (no closure over deeper hops to iterate).
        if (options.source !== undefined) {
          const demanded = demandSeed({ entries: instance.rawEntries, sources: scanSources });
          if (demanded.size > 0) {
            instance = await adapterInstance({ ...positionedBase, types: [...demanded] });
            projection = instanceSchemaFromDescriptors({
              adapterType: t.slug,
              entries: instance.rawEntries,
              descriptors: instance.introspection.descriptors,
              ...(instance.metaDescriptor !== null
                ? { metaDescriptor: instance.metaDescriptor }
                : {}),
              supportsInPlaceUpdate,
              lazilyWalked: instance.lazilySurfaced,
            });
          }
        }
        // The positioned connection's own selections and named types (its
        // listen's `-[t:Tables WHERE t.Name == "Deals"]->`, a parameter's
        // `Deals Change`), refined from its own root, as the unpositioned
        // pass does from the meta root.
        const key = schemaKey(t.slug, t.credentialsId, t.posKey);
        const chains = allChains.filter((chain) => {
          const manifest = manifestBySlug.get(chain.adapter);
          const credentialsId = chain.credential !== undefined ? credentialsByName[chain.credential]?.id : undefined;
          return manifest !== undefined && schemaKey(chain.adapter, credentialsId, positionKeyForManifest(manifest, chain.constructionArgs)) === key;
        });
        if (chains.length > 0) {
          const refined = await refineInstanceSchema({
            instance: {
              adapterType: t.slug,
              schema: projection.schema,
              entryPoints: instance.entryPoints,
              describeType: instance.describeType,
              membersOf: instance.membersOf,
              rootMembers: instance.rootMembers,
              describeLanding: instance.describeLanding,
            },
            chains,
          });
          notes.push(...refined.notes);
          projection = { ...projection, schema: refined.schema };
        }
        schemaByAdapterAndCred.set(key, projection);
        notes.push(...projection.notes);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        gaps.push({ adapter: t.slug, detail });
        notes.push(`${t.slug}: positioned introspection failed (${detail}) — instance untyped`);
      }
    }),
  );

  const catalog: Catalog = {
    adapter(name): AdapterSpec | undefined {
      const manifest = manifestBySlug.get(name);
      if (!manifest) return undefined;
      return {
        ...packageOf(manifest),
        constructionArgs: constructionArgsOf(manifest),
        ...(manifest.declaredCredentials !== undefined ? { declaredCredentials: [...manifest.declaredCredentials] } : {}),
        ...listenVocabularyOf(manifest),
      };
    },
    credential(name): CredentialSpec | undefined {
      const row = credentialsByName[name];
      return row ? { adapters: row.adapters, ...(row.credential !== undefined ? { credential: row.credential } : {}) } : undefined;
    },
    credentialNames(): string[] {
      return Object.keys(credentialsByName);
    },
    // A team plugin is found by its key alone: a bare name is the platform's.
    plugin(name): PluginSpec | undefined {
      return platformPluginSpecNamed(name, platformModules()) ?? (Object.hasOwn(plugins, name) ? plugins[name] : undefined);
    },
    pluginNames: () => Object.keys(plugins),
    instantiate(adapterName, args): InstanceSchema | undefined {
      const manifest = manifestBySlug.get(adapterName);
      if (!manifest) return undefined;
      // The entry position from the construction's position args. A positioned
      // lookup that misses (e.g. an unknown spreadsheet Title) falls back to the
      // meta-position schema — mirroring the adapter's own fallback, so the
      // author still gets a coherent (unpositioned) surface.
      const posKey = positionKeyForManifest(manifest, args);
      if (!manifest.requiredCredentialType) {
        return (
          schemaByAdapterAndCred.get(schemaKey(adapterName, undefined, posKey))?.schema ??
          schemaByAdapterAndCred.get(schemaKey(adapterName))?.schema
        );
      }
      const credentialName = args?.credentials?.trim();
      const credentialsId = credentialName
        ? credentialsByName[credentialName]?.id
        : undefined;
      if (credentialsId) {
        return (
          schemaByAdapterAndCred.get(schemaKey(adapterName, credentialsId, posKey))?.schema ??
          schemaByAdapterAndCred.get(schemaKey(adapterName, credentialsId))?.schema
        );
      }
      // An unresolvable credential leaves the instance UNTYPED — the checker's
      // sanctioned "I can't produce a schema" answer, which makes every
      // schema-typed check stay silent for it while the credential error itself
      // is reported on its own.
      //
      // This used to fall back to the first prefetched schema for the adapter,
      // on the theory that the same service type means the same vocabulary.
      // It doesn't: a schema is per (adapter, CREDENTIAL, position), so the
      // fallback answered with a DIFFERENT connection's surface — and, being
      // plausible, it concealed the very failure it was papering over. Two live
      // bugs hid behind it (a Slack credential the authoring surface filtered
      // out; an entry position that never reached the prefetch), each looking
      // like a type error in a healthy movement rather than the credential
      // failure it was. Silence is the honest answer.
      return undefined;
    },
    constructionArgOptions({ adapter, credentialName, arg }) {
      const manifest = manifestBySlug.get(adapter);
      // Not an entry-position arg → undefined ⇒ the checker leaves it unchecked.
      if (!manifest?.positionArgs?.some((pa) => pa.name === arg)) return undefined;
      const credentialsId = credentialName ? credentialsByName[credentialName]?.id : undefined;
      // Empty array when options didn't resolve ⇒ checker skips (never mis-warns).
      return argOptions.get(`${adapter}::${credentialsId ?? ''}::${arg}`) ?? [];
    },
    // Deployment state, read per assembly: the model map is fixed for the
    // process, so this is the same answer the run's model layer will give.
    models: () => availableChatModels(),
  };

  // The same schemas, re-addressed for a SNAPSHOT: by the credential import
  // name the program wrote rather than by credential id, which is the only
  // handle a serialized snapshot (and the checker reading it) has.
  //
  // Driven by the CONSTRUCTIONS, so the key is built from the very text
  // `instantiate` will later resolve — the two cannot drift apart into naming
  // one instance differently. No fallback to the meta-position projection: the
  // snapshot's own `instantiate` falls back at READ time, and writing the
  // unpositioned surface under a positioned key would assert that the pinned
  // node has leaves it does not have.
  const instanceSchemas: InstanceSchemaEntry[] = [];
  const seenInstances = new Set<string>();
  for (const ref of instances) {
    const manifest = manifestBySlug.get(ref.adapter);
    if (!manifest) continue;
    const positionKey = positionKeyForManifest(manifest, ref.constructionArgs);
    const dedupe = `${ref.adapter}::${ref.credential ?? ''}::${positionKey}`;
    if (seenInstances.has(dedupe)) continue;
    seenInstances.add(dedupe);
    const credentialsId =
      ref.credential !== undefined ? credentialsByName[ref.credential]?.id : undefined;
    const projection = schemaByAdapterAndCred.get(
      schemaKey(ref.adapter, credentialsId, positionKey),
    );
    if (!projection) continue;
    instanceSchemas.push({
      adapter: ref.adapter,
      ...(ref.credential !== undefined ? { credentialName: ref.credential } : {}),
      positionKey,
      schema: projection.schema,
      notes: projection.notes,
    });
  }

  // The same option lists, re-keyed by credential IMPORT NAME — what a snapshot
  // can carry and what `instantiate` will look up.
  const positionArgOptions: Record<string, Record<string, Record<string, string[]>>> = {};
  for (const [credentialName, row] of [
    ...Object.entries(credentialsByName),
    // The credential-free slot, so an adapter that takes position args without
    // a credential still publishes its options.
    ['', { id: undefined }] as [string, { id?: string }],
  ]) {
    for (const manifest of manifests) {
      for (const pa of manifest.positionArgs ?? []) {
        const options = argOptions.get(`${manifest.adapterType}::${row.id ?? ''}::${pa.name}`);
        if (options === undefined) continue;
        ((positionArgOptions[manifest.adapterType] ??= {})[credentialName] ??= {})[pa.name] =
          options;
      }
    }
  }

  return {
    catalog: {
      catalog,
      resolveCredentialId: (name) => credentialsByName[name]?.id,
      credentialsByName,
      resolveFile,
      notes,
      gaps,
      instanceSchemas,
      positionArgOptions,
      ...(importsAcrossVersions.size > 0 ? { importsAcrossVersions } : {}),
      cost: {
        pairs: pairs.length,
        positionedPairs: positionedTargets.size,
        warmPairs,
        demandRounds,
      },
    },
    manifests,
    credentialRows,
    fileSources,
    teamPlugins,
  };
}

/** The full-workspace path → source map (the no-source sweep's resolver
 *  base — the dev CLI's catalog dump has no root program to walk from): every
 *  file a program pinned to `pin` may import. */
async function allTeamMovementSources(
  teamId: TeamId,
  { pin, pins }: { pin: LanguageVersion; pins: Map<string, LanguageVersion> },
): Promise<Map<string, string>> {
  const rows = (await listMovementRows(teamId as unknown as string)).filter((row) => !onOtherVersions(pin, row.languageVersion));
  for (const row of rows) pins.set(row.name, row.languageVersion);
  return new Map(rows.map((row) => [row.name, row.source]));
}

// ═══════════════════════════════════════════════════════════════════════════
// Catalog snapshot — the catalog as plain JSON (`CatalogSnapshot`,
// movement-lang/service/snapshot.ts) so the browser editor can parse /
// check / complete offline. The editor rebuilds a checker `Catalog` from
// it via `fromCatalogSnapshot`.
//
// Two forms, one builder (`movementCatalogSnapshotForTeam`):
//
//   - NO source — a fast SKELETON: adapters/construction-args, credentials,
//     plugins and kg from DB + manifests only, NO external introspection,
//     `schemas` empty. The editor's first paint.
//   - WITH source — the same skeleton with `schemas` filled from the COMPILE
//     path (`movementCatalogForTeam`), so the editor type-checks against
//     demand-scoped, positioned and narrowing-refined schemas: the compiler's
//     own answer, serialized.
//
// The checker is silent on unknown schemas, so diagnostics only tighten as the
// filled snapshot replaces the skeleton — no error flicker.
//
// Both gather inputs from the database and live introspection, then hand them
// to `buildCatalogSnapshot` (movement-engine) — the pure builder `listen-fire` calls
// with what it scanned from a project, so the two cannot project a manifest
// differently.
// ═══════════════════════════════════════════════════════════════════════════

export interface TeamCatalogSnapshot {
  snapshot: CatalogSnapshot;
  /** Honest gaps hit while assembling (untyped adapters, collisions, …). */
  notes: string[];
  /** Per remote-adapter-install connection status — 'needs-secret' when the
   *  install has no credential yet, 'connected' once its secret is provisioned.
   *  Agent-view only (NOT on the checker's `CatalogSnapshot`): construction is
   *  credential-free, so this is a connection fact, not a type-catalog fact. */
  remoteConnections?: Record<string, 'connected' | 'needs-secret'>;
  /**
   * Referenced adapters that could NOT be typed (introspection failed, or the
   * construction's credential didn't resolve) — the same structured signal
   * `movementCatalogForTeam` reports. Only populated for the source-aware form;
   * the skeleton introspects nothing, so it has nothing to fail at.
   *
   * The editor needs this to tell "this instance is untyped, so I am staying
   * silent about it" apart from "this instance is fine" — the two look
   * identical in the diagnostics, which is why it must be said out loud.
   */
  gaps?: CatalogGap[];
}

/** What one engine run is handed: the snapshot it checks and runs against,
 *  and the credential ids its host resolves adapters with. */
export interface RunCatalogSnapshot {
  snapshot: CatalogSnapshot;
  /**
   * Credential import name → `external_service_credentials.id`. Beside the
   * snapshot, never in it: the snapshot is what the engine and the browser
   * read, and credentials stay with the host that resolves adapters.
   */
  credentialIds: Record<string, string>;
  /** Honest gaps hit while assembling, as on the editor's form. */
  notes: string[];
}

/**
 * The agent-facing projection of a catalog snapshot — the curated view BOTH
 * the MCP `listCatalog` tool and the in-app agent return (one source of truth;
 * the raw snapshot also carries editor-only detail the agent doesn't need).
 * Per adapter: its construction args, whether it needs a credential, HOW it
 * connects ('oauth' | 'key-entry' | 'intrinsic' | 'handshake' | 'app-only',
 * absent ⇒ none), and — where the manifest states
 * one — `triggerExpectation`, the plain-language truth about what a listener
 * fires on. That rides HERE (the discovery surface, before any credential
 * exists) so the author grounds trigger-surface claims at the moment they
 * form the mental model, not after connecting via describeInstance.
 */
export function toAgentCatalogView(input: {
  snapshot: CatalogSnapshot;
  notes: string[];
  remoteConnections?: Record<string, 'connected' | 'needs-secret'>;
}) {
  const { snapshot, notes, remoteConnections } = input;
  return {
    adapters: Object.fromEntries(
      Object.entries(snapshot.adapters).map(([slug, spec]) => {
        // A remote install connects its secret via a key-entry link. Surface
        // that connect method + whether it's connected yet — WITHOUT flipping
        // `requiresCredential` (construction stays credential-free). A remote
        // adapter with no credential yet reads 'needs-secret' so the author
        // knows to connect it before relying on a live listener.
        const remoteStatus = remoteConnections?.[slug];
        const connect = remoteStatus !== undefined ? ('key-entry' as const) : spec.connect;
        const writtenAs = connectWrittenAs(slug);
        return [
          slug,
          {
            // The full construction signature reaches the agent here — each arg
            // with its kind, whether it's required, and (for position args) the
            // type whose members are the value enum. `requiresCredential` is
            // true only when the folded-in credential slot is REQUIRED (a
            // credential-free adapter exposes an optional slot, not a demand).
            constructionArgs: spec.constructionArgs,
            // How a program's `connect` names it: a package module by its
            // package, the platform's own by `#` and its key. A unit is
            // listened to by name, never connected.
            ...(writtenAs !== undefined ? { writtenAs } : {}),
            requiresCredential: spec.constructionArgs.some(
              (a) => a.kind === 'credential' && a.required,
            ),
            ...(connect !== undefined ? { connect } : {}),
            ...(remoteStatus !== undefined ? { remoteConnection: remoteStatus } : {}),
            ...(spec.triggerExpectation !== undefined
              ? { triggerExpectation: spec.triggerExpectation }
              : {}),
            ...(spec.schemaShape !== undefined ? { schemaShape: spec.schemaShape } : {}),
          },
        ];
      }),
    ),
    credentials: snapshot.credentials,
    plugins: snapshot.plugins,
    notes,
  };
}

/** Adapter inputs to `buildCatalogSnapshot`, by slug, so the compile path's
 *  schemas can be filled in before the snapshot is built. */
type SnapshotAdapters = Map<string, CatalogAdapterInput & { schemas: Record<string, InstanceSchema> }>;

/** Every manifest's adapter entry with no schemas yet — DB + manifests only. */
function skeletonAdapters(input: {
  manifests: AdapterManifest[];
  credentialRows: CredentialRow[];
  notes: string[];
}): SnapshotAdapters {
  const { manifests, credentialRows, notes } = input;
  const adapters: SnapshotAdapters = new Map();
  for (const manifest of manifests) {
    // How this adapter is connected, surfaced up-front so an author never
    // authors toward (then fails to connect) an app-only adapter: reuse the
    // SAME derivation connectCredential applies — 'oauth'/'key-entry'/
    // 'intrinsic'/'handshake' when a link can be minted, else 'app-only' (a
    // credential is needed but connects in-app). Absent ⇒ no credential needed.
    const declared = manifest.requiredCredentialType;
    const connect =
      declared === undefined ? undefined : isCredentialType(declared) ? connectMethodForType(declared) : 'app-only';
    const entry: CatalogAdapterInput & { schemas: Record<string, InstanceSchema> } = {
      manifest,
      ...packageOf(manifest),
      ...(connect !== undefined ? { connect } : {}),
      schemas: {},
    };
    if (
      manifest.requiredCredentialType &&
      !credentialRows.some((r) => r.type === manifest.requiredCredentialType)
    ) {
      const note = `${manifest.adapterType}: no ${manifest.requiredCredentialType} credential on this team — instance untyped`;
      notes.push(note);
      // Carry the reason in the snapshot itself so the editor's hover can
      // explain WHY this adapter's instances are untyped.
      entry.schemaNotes = { '': [note] };
    }
    adapters.set(manifest.adapterType, entry);
  }
  return adapters;
}

/** Fill skeleton entries with the compile path's instance schemas and
 *  position-arg options. */
function fillCompiledSchemas(adapters: SnapshotAdapters, live: TeamMovementCatalog): void {
  for (const instance of live.instanceSchemas) {
    const adapter = adapters.get(instance.adapter);
    if (!adapter) continue;
    adapter.schemas[
      instanceSchemaKey({
        ...(instance.credentialName !== undefined
          ? { credentialName: instance.credentialName }
          : {}),
        positionKey: instance.positionKey,
      })
    ] = instance.schema;
  }
  // What each `spreadsheet:`-style arg can actually be set to, so a value
  // naming nothing WARNS instead of silently falling back to the
  // unpositioned surface.
  for (const [slug, byCredential] of Object.entries(live.positionArgOptions)) {
    const adapter = adapters.get(slug);
    if (adapter) adapter.constructionArgOptions = byCredential;
  }
}

function credentialsOf(
  credentialsByName: TeamMovementCatalog['credentialsByName'],
): { credentials: Record<string, CredentialSpec>; credentialIds: Record<string, string> } {
  const credentials: Record<string, CredentialSpec> = {};
  const credentialIds: Record<string, string> = {};
  for (const [name, row] of Object.entries(credentialsByName)) {
    credentials[name] = { adapters: row.adapters, ...(row.credential !== undefined ? { credential: row.credential } : {}) };
    credentialIds[name] = row.id;
  }
  return { credentials, credentialIds };
}

/**
 * The snapshot one engine run checks and runs against: the editor's typed form
 * built from a single compile-path assembly. `files` is the program's import
 * closure, which is all a run can resolve; the editor's form also lists every
 * saved movement for import completion, a cost that grows with the team and
 * that a firing has no use for.
 */
export async function runCatalogSnapshotForTeam(
  teamId: TeamId,
  options: { source: string; languageVersion?: LanguageVersion; imports: ImportText; audience: CatalogAudience },
): Promise<RunCatalogSnapshot> {
  const refusal = mcpDisabledRefusal(options.source);
  if (refusal !== undefined) throw new Error(refusal);
  return runSnapshotOf(await assembleTeamCatalog(teamId, options), options);
}

function runSnapshotOf(
  { catalog: live, manifests, credentialRows, fileSources, teamPlugins }: AssembledTeamCatalog,
  { languageVersion }: { languageVersion?: LanguageVersion },
): RunCatalogSnapshot {
  const notes = [...live.notes];
  const adapters = skeletonAdapters({ manifests, credentialRows, notes });
  fillCompiledSchemas(adapters, live);
  const { credentials, credentialIds } = credentialsOf(live.credentialsByName);
  return {
    snapshot: buildCatalogSnapshot({
      adapters: [...adapters.values()],
      credentials,
      plugins: snapshotPluginSpecs(pluginSpecsFor({ teamPlugins, languageVersion }), { languageVersion }),
      files: Object.fromEntries([...fileSources].map(([name, source]) => [name, { source }])),
      models: availableChatModels(),
    }),
    credentialIds,
    notes,
  };
}

/**
 * The per-team snapshot.
 *
 * WITHOUT a source: the SKELETON — DB + manifests only, no external service
 * touched, `schemas` empty for every adapter. This is the editor's first paint.
 *
 * WITH a source: the same skeleton, with `schemas` filled from
 * `movementCatalogForTeam` — the compile path itself. That means the editor
 * checks against demand-scoped, POSITIONED and NARROWING-REFINED schemas: the
 * compiler's own answer, serialized, rather than a thinner one the editor
 * assembled its own way.
 *
 * That divergence was a live bug class, not a theoretical one. The editor could
 * only ask about an (adapter, credential) pair, so a construction that pinned an
 * entry position (`google_sheets(…, spreadsheet: "LP Commitments")`) or narrowed
 * one (`-[s:Spreadsheet WHERE \`Title\` == "…"]->`) was introspected
 * unpositioned and unrefined — and the editor reported a correct program's own
 * table as an unknown edge while `save` compiled it fine.
 */
export async function movementCatalogSnapshotForTeam(
  teamId: TeamId,
  options: {
    /**
     * The program being edited. Its constructions decide which instances are
     * introspected, at which positions, and which types are described — so the
     * cost is bounded by what the program actually names.
     */
    source?: string;
    /** `source`'s language-version pin — absent means the current version. */
    languageVersion?: LanguageVersion;
    /** Which connections the snapshot holds. */
    audience: CatalogAudience;
  },
): Promise<TeamCatalogSnapshot> {
  const notes: string[] = [];

  const { manifests, remoteSlugs } = await teamAdapterManifestSet(teamId, { notes });
  const teamPlugins = await teamPluginsNoted(teamId, { notes });
  const credentialRows = await loadCredentialRows(teamId, options.audience);
  const credentialsByName = credentialImportNames({ rows: credentialRows, manifests });

  const adapters = skeletonAdapters({ manifests, credentialRows, notes });
  // WITH a source: fill the schemas from the compile path, so the editor reads
  // exactly what `save` will compute. One routine, two consumers — which is the
  // whole point; a second implementation here is what let them disagree.
  let gaps: CatalogGap[] = [];
  if (options.source !== undefined) {
    const live = await movementCatalogForTeam(teamId, {
      audience: options.audience,
      source: options.source,
      ...(options.languageVersion !== undefined ? { languageVersion: options.languageVersion } : {}),
    });
    notes.push(...live.notes);
    gaps = live.gaps;
    fillCompiledSchemas(adapters, live);
  }

  const { credentials } = credentialsOf(credentialsByName);

  const plugins = snapshotPluginSpecs(pluginSpecsFor({ teamPlugins, languageVersion: options.languageVersion }), {
    languageVersion: options.languageVersion,
  });

  // Saved movement files — the import-path namespace. Carrying the
  // sources keeps the editor full-fidelity offline: imports resolve,
  // library exports complete, imported movements typecheck at call sites.
  // Only the files the program may import: a file on another version is
  // never offered. A person is sent only the files they may read: this is
  // text, and a release pin is checked on the server against the program's
  // import closure, so withholding a library here costs its check nothing.
  const pin = options.languageVersion ?? LANGUAGE_VERSION;
  const readable =
    options.audience.for === 'run'
      ? undefined
      : await readableIds(options.audience.for, { thing: 'automation', teamIds: [teamId] });
  const files: Record<string, { source: string }> = {};
  for (const row of await listMovementRows(teamId as unknown as string)) {
    if (onOtherVersions(pin, row.languageVersion)) continue;
    if (readable !== undefined && !readable.has(row.id)) continue;
    files[row.name] = { source: row.source };
  }

  // Remote-adapter connection status: 'connected' once the install carries a
  // credential FK, else 'needs-secret'. Keyed by slug; agent-view only. The
  // install's secret is a connection like any other: one this audience may
  // not use reads as no secret at all. Only the installs the snapshot offers
  // as adapters: a plugin module, or a slug a built-in wins, is none.
  const loadedIds = new Set(credentialRows.map((row) => row.id));
  const remoteConnections: Record<string, 'connected' | 'needs-secret'> = {};
  try {
    for (const row of await listRemoteAdapters({ teamId })) {
      if (!remoteSlugs.has(row.adapter_type)) continue;
      const secretId = row.credentials_id;
      remoteConnections[row.adapter_type] = secretId !== null && loadedIds.has(secretId) ? 'connected' : 'needs-secret';
    }
  } catch {
    // A listing failure is already surfaced via `notes` by teamAdapterManifestSet.
  }

  return {
    snapshot: buildCatalogSnapshot({
      adapters: [...adapters.values()],
      credentials,
      plugins,
      files,
      models: availableChatModels(),
    }),
    // With a source, the compile path's notes repeat what this read noted.
    notes: [...new Set(notes)],
    remoteConnections,
    ...(gaps.length > 0 ? { gaps } : {}),
  };
}

// ── On-demand instance schemas (the streaming half of the skeleton) ────────

export interface DescribedInstance {
  /** Null when the pair can't be introspected — the instance stays
   *  untyped and the checker stays silent for it, by design. */
  schema: InstanceSchema | null;
  notes: string[];
  /**
   * THE WALK'S ANSWER: the node at the requested position (the root when none
   * was given) — what it is, its properties, and every edge leaving it, each
   * edge carrying what it lands on and the address that walks it.
   *
   * This is the shape the contract is converging on: one call, one shape at
   * every depth, and no second mechanism by which a type becomes known. It is
   * present only for adapters that walk (`edgesFrom`); while the rest are
   * Every adapter walks, so this is THE answer — there is no second view of
   * the same graph to disagree with.
   *
   */
  node?: WalkedNode;
  /** The adapter's user-facing one-liner (what it is, what connecting it does). */
  description?: string;
  /** Plain-language truth about what a listener on this adapter fires on —
   *  the agent grounds trigger claims in this rather than inventing them. */
  triggerExpectation?: string;
  /** Movement-authoring tips and caveats for the agent — adapter-specific
   *  guidance that helps it write correct movements. Not surfaced in any
   *  public or user-facing UI; for the authoring agent only. */
  authoringHints?: string;
  /** Who a movement over this system runs AS (the connecting account), and
   *  whose activity triggers a listener on it — derived from the manifest's
   *  credential + registered-actor facts, so the identity idiosyncrasy is
   *  carried by the manifest rather than hand-written prose. Absent for a
   *  system with neither axis (an intrinsic, or a manual/scheduled channel). */
  identity?: string;
  /** What Listen-Fire can and can't do with this system — read/write limits and
   *  whether it can be listened to — derived from its methods + triggers.
   *  Absent when there's nothing limiting to say. */
  capability?: string;
}

/** The manifest's prose about a system — true whether or not it can be introspected. */
type DescribedAbout = Pick<
  DescribedInstance,
  'description' | 'triggerExpectation' | 'authoringHints' | 'identity' | 'capability'
>;

type DescribeCandidate = { id: string; rowName: string; adapters: string[] };

/**
 * Which connection a describe runs against. Naming one is exact — it's the
 * same name the movement source imports by. Naming none is the documented
 * default ("defaults to the system name"), and is the ordinary first hop: an
 * author exploring a system hasn't seen its connections' stored names yet.
 *
 * Ambiguity is reported, never guessed — two connections to one system are two
 * different workspaces, and quietly describing the wrong one is worse than
 * asking. Every unresolved case names what IS reachable, since that's the way
 * out of it.
 */
export function resolveDescribeConnection(input: {
  candidates: DescribeCandidate[];
  requested?: string;
  systemNames: (string | undefined)[];
  credentialType: string;
}): { row: DescribeCandidate } | { note: string } {
  const reachable = () => input.candidates.map((c) => `'${c.rowName}'`).join(', ');

  if (input.candidates.length === 0) {
    return { note: `no ${input.credentialType} credential on this team — instance untyped` };
  }
  if (input.requested !== undefined) {
    const named = input.candidates.find((c) => c.rowName === input.requested);
    return named
      ? { row: named }
      : { note: `connection '${input.requested}' not found — its connections are: ${reachable()}` };
  }

  const systemNames = new Set(
    input.systemNames.filter((n): n is string => n !== undefined).map((n) => n.toLowerCase()),
  );
  const namedForSystem = input.candidates.find((c) => systemNames.has(c.rowName.toLowerCase()));
  if (namedForSystem) return { row: namedForSystem };
  if (input.candidates.length === 1) return { row: input.candidates[0] };

  return {
    note: `several connections could serve — name one of: ${reachable()}`,
  };
}

/**
 * Run a requested narrowing through the SAME machinery the checker's chain
 * pre-pass uses (`refinements.ts`), and report the outcome honestly. `where` is
 * parsed by the language's own expression parser — narrowing on inspect and
 * narrowing in a movement are one vocabulary, not two.
 */
async function applyNarrowing(input: {
  instance: Awaited<ReturnType<typeof cachedAdapterInstance>>;
  adapterType: string;
  narrow: { type: string; where: string };
  languageVersion: LanguageVersion;
}): Promise<{
  schema: InstanceSchema | null;
  notes: string[];
  /** Kept internal: the outcome is folded into `notes`, which IS read. The
   *  structured form used to ride out on `DescribedInstance.narrowed` and had
   *  zero readers anywhere — agent, editor or test. */
  report: { type: string; where: string } & Record<string, unknown>;
}> {
  const { instance, narrow } = input;
  const miss = (error: string, members?: string[]) => ({
    // Never the unnarrowed surface: the narrowing WAS the request, and a thin
    // shared surface returned as though it answered is precisely the silent
    // degradation this path exists to prevent.
    schema: null,
    notes: [error],
    report: { type: narrow.type, where: narrow.where, error, ...(members ? { members } : {}) },
  });

  let filter: Expression;
  try {
    filter = parseMovementExpression(narrow.where, input.languageVersion);
  } catch (err) {
    return miss(
      `narrow: could not parse \`where\` (${err instanceof Error ? err.message : String(err)}) — ` +
        'it is a movement-lang predicate, e.g. `listName` == "Pipeline"',
    );
  }

  const result = await narrowForInspection({
    instance: {
      adapterType: input.adapterType,
      schema: instance.projection.schema,
      entryPoints: instance.entryPoints,
      describeType: instance.describeType,
      membersOf: instance.membersOf,
    },
    typeName: narrow.type,
    filter,
  });

  if (result.ok) {
    return {
      schema: result.schema,
      notes: [],
      report: {
        type: narrow.type,
        where: narrow.where,
        member: result.member,
        as: result.refinedName,
      },
    };
  }

  const failure = result.failure;
  switch (failure.kind) {
    case 'not-polymorphic':
      return miss(
        `narrow: \`${narrow.type}\` has no members to narrow to — it is not a polymorphic type on this connection ` +
          '(an edge that lists `members` is the narrowable one)',
      );
    case 'undecidable':
      return miss(
        `narrow: ${JSON.stringify(narrow.where)} cannot be decided while typing — a narrowing predicate must compare a ` +
          "member's own labelled fields to literals (no AI(), traversals, or runtime values)",
      );
    case 'no-match':
      return miss(
        `narrow: no member of \`${narrow.type}\` matches ${JSON.stringify(narrow.where)} — its members are: ` +
          failure.members.join(', '),
        failure.members,
      );
    case 'no-descriptor':
      return miss(
        `narrow: \`${narrow.type}\` narrowed to \`${failure.member}\`, but describing that member returned nothing`,
      );
    case 'error':
      return miss(`narrow: narrowing \`${narrow.type}\` failed (${failure.message})`);
    default:
      throw new Error(`Unhandled narrow failure: ${neverAsAny(failure)}`);
  }
}

/**
 * Stand at a position and describe what is there — the walk's half of a
 * describe.
 *
 * Three outcomes, and they are deliberately distinguishable. The adapter does
 * not walk: nothing to say (every built-in does; a remote install may not).
 * The path lands somewhere: the node. The path lands NOWHERE: a note saying
 * so, never the root's answer — a call that quietly answers a different
 * question than the one asked is the silent degradation this model removes.
 */
async function walkFor(input: {
  instance: CachedAdapterInstance;
  at?: string;
}): Promise<{ node?: WalkedNode; notes: string[] }> {
  const at = input.at?.trim();

  const steps = at ? parseTraversalPath(at) : [];
  if (steps === undefined) {
    return { notes: [`position: ${JSON.stringify(at)} is not a path — echo one an edge handed back`] };
  }

  const hop = await input.instance.walkFrom(steps);
  if (!hop) {
    // No walk at all is not a failure to report; a walk that went nowhere is.
    return steps.length === 0
      ? { notes: [] }
      : { notes: [`position: ${JSON.stringify(at)} reaches nothing on this connection`] };
  }

  return { node: walkedNodeFrom({ hop, at: at ?? '' }), notes: [] };
}

/**
 * One (adapter, credential) pair's `InstanceSchema` — the same projection
 * the compile path uses, behind the same TTL cache (./instance_cache.ts).
 * `credentialName` is the credential IMPORT name the editor sees in the
 * snapshot. Absent for credential-free adapters, and absent when the caller
 * wants the system's default connection (`resolveDescribeConnection`).
 */
export async function describeMovementInstance(input: {
  teamId: TeamId;
  audience: CatalogAudience;
  adapter: string;
  credentialName?: string;
  /** Scope the (expensive) per-type describes to just these type names —
   *  the nodes-then-per-node contract. Omitted = the full surface. The
   *  walked `node` always comes back either way. */
  types?: string[];
  /** Narrow a POLYMORPHIC type to one member and describe that member —
   *  `where` is movement-lang predicate source, parsed by the language's own
   *  parser, so exploring and authoring share one vocabulary (the string that
   *  narrows here is the string that goes in the `WHERE`). */
  narrow?: { type: string; where: string };
  /** The language `narrow.where` is written in — the program's pin when a
   *  program asks; absent means the current version, which is what an agent
   *  inspecting a system writes. */
  languageVersion?: LanguageVersion;
  /**
   * WHERE TO STAND. An address handed back by a previous call — one of the
   * edges' `position` strings — echoed verbatim. Absent means the root, which
   * is not a special case but simply the node you get when you name no path.
   *
   * The caller never constructs one of these: an address is only ever learned
   * by walking, which is what keeps a position a route the adapter handed over
   * rather than a name that encodes one.
   *
   */
  position?: string;
  /**
   * The NAMES the caller's program mentions (`referencedNames(source)`).
   *
   * Scopes the describes to the types actually named, so the editor and the
   * compiler see the SAME schema for one source instead of two different
   * answers. Ignored when `types` is given explicitly.
   *
   * Names, not the source text: `describeInstance` is a tRPC QUERY, so its
   * input rides in the URL and a movement of any size overruns it.
   *
   * Matched EXACTLY against published entry names, and only matches are
   * demanded — so an over-inclusive list (which `referencedNames` deliberately
   * is, being lexical) costs nothing. Passing an unmatched name through as a
   * `type` would instead ask the adapter to describe something it never
   * published, which for a container-shaped adapter means resolving that name
   * across the whole workspace.
   *
   */
  mentions?: readonly string[];
  /** Drop the cached entry first — re-introspect the external service. */
  forceRefresh?: boolean;
}): Promise<DescribedInstance> {
  const adapterType = input.adapter;
  const target = await resolveDescribeTarget(input);
  if ('note' in target) return { schema: null, notes: [target.note], ...target.about };
  const { about, credentialsId } = target;

  try {
    const base = {
      adapterType,
      teamId: input.teamId,
      audience: input.audience,
      ...(credentialsId !== undefined ? { credentialsId } : {}),
      ...(input.forceRefresh !== undefined ? { forceRefresh: input.forceRefresh } : {}),
    };
    // DEMAND-SCOPE FROM THE SOURCE, exactly as the compile path does.
    //
    // A container-shaped adapter refuses a full-surface describe (it is the
    // 1+N this model exists to kill), so an unscoped call returns every
    // position `undescribed`. The compile path never noticed because it always
    // demand-scopes; the EDITOR could not, having no way to say what it wanted
    // — so for attio, airtable, sheets and affinity it received a hollow
    // schema and the checker reported real errors on correct programs
    // (`'-[:Companies]->' is read-only on 'crm'`, because nothing described
    // the root's writable edges).
    //
    // Two consumers of one instance were reading two different schemas from
    // the same source. That divergence is the defect; the same `demandSeed`
    // on both sides is the fix.
    //
    // `types` still wins when given — an explicit ask is not second-guessed.
    let types = input.types;
    if (types === undefined && input.mentions !== undefined) {
      const seedInstance = await cachedAdapterInstance({ ...base, types: [] });
      // THE SAME demand rule the compile path runs — including its "every
      // firing entry, named or not" clause. Reimplemented here, it lost that
      // clause and the editor reported a correct movement's own event type as
      // unknown.
      types = [...demandSeed({ entries: seedInstance.rawEntries, mentions: input.mentions })];
    }
    const instance = await cachedAdapterInstance({
      ...base,
      ...(types !== undefined ? { types } : {}),
    });
    const narrowed = input.narrow
      ? await applyNarrowing({
          instance,
          adapterType,
          narrow: input.narrow,
          languageVersion: input.languageVersion ?? LANGUAGE_VERSION,
        })
      : undefined;

    const walked = await walkFor({ instance, at: input.position });

    return {
      ...(walked.node ? { node: walked.node } : {}),
      schema: narrowed?.schema === null ? null : normaliseSchemaForAgent(narrowed?.schema ?? instance.projection.schema),
      notes: [...instance.projection.notes, ...(narrowed?.notes ?? []), ...walked.notes],
      ...about,
    };
  } catch (err) {
    return {
      schema: null,
      notes: [
        `${input.adapter}: introspection failed (${err instanceof Error ? err.message : String(err)}) — instance untyped`,
      ],
      ...about,
    };
  }
}

/**
 * Which instance a describe reads: the adapter's manifest prose (carried on
 * every answer, so it is there even when introspection fails) and the
 * credential the named connection resolves to. A note instead when there is
 * nothing to describe against.
 */
async function resolveDescribeTarget(input: {
  teamId: TeamId;
  audience: CatalogAudience;
  adapter: string;
  credentialName?: string;
}): Promise<
  | { about: DescribedAbout; credentialsId?: string; connectionName?: string }
  | { note: string; about?: DescribedAbout }
> {
  const adapterType = input.adapter;
  const manifests = await teamAdapterManifests(input.teamId, []);
  const manifest = manifests.find((m) => m.adapterType === adapterType);
  if (!manifest) return { note: `${input.adapter}: unknown adapter` };

  const identity = deriveIdentityNote(manifest);
  const capability = deriveCapabilityNote(manifest);
  const about: DescribedAbout = {
    ...(manifest.description ? { description: manifest.description } : {}),
    ...(manifest.triggerExpectation ? { triggerExpectation: manifest.triggerExpectation } : {}),
    ...(manifest.authoringHints ? { authoringHints: manifest.authoringHints } : {}),
    ...(identity ? { identity } : {}),
    ...(capability ? { capability } : {}),
  };

  if (!manifest.requiredCredentialType) return { about };
  const credentialRows = await loadCredentialRows(input.teamId, input.audience);
  const credentialsByName = credentialImportNames({ rows: credentialRows, manifests });
  const resolved = resolveDescribeConnection({
    candidates: Object.values(credentialsByName).filter((c) => c.adapters.includes(adapterType)),
    ...(input.credentialName !== undefined ? { requested: input.credentialName } : {}),
    systemNames: [input.adapter, adapterType, manifest.displayName],
    credentialType: manifest.requiredCredentialType,
  });
  if ('note' in resolved) return { note: `${input.adapter}: ${resolved.note}`, about };
  return { about, credentialsId: resolved.row.id, connectionName: resolved.row.rowName };
}

/**
 * The connection a describe of this system reads, when one stands behind it:
 * the same resolution as `describeMovementInstance`, so what is said about who
 * may use it is said of the connection the description came from. None for a
 * system that needs no connection, or when no connection the caller may use
 * serves it.
 */
export async function describedConnectionOf(input: {
  teamId: TeamId;
  audience: CatalogAudience;
  adapter: string;
  credentialName?: string;
}): Promise<{ id: string; name: string } | undefined> {
  const target = await resolveDescribeTarget(input);
  if (!('credentialsId' in target) || target.credentialsId === undefined || target.connectionName === undefined) return undefined;
  return { id: target.credentialsId, name: target.connectionName };
}

/**
 * The record types a walk left as STUBS, described by name: each one's fields
 * and identity, as the edge that reaches it would land on them.
 *
 * Through the same cached instance the compile path and describe use, scoped to
 * just these types — so the fetches are shared (single-flight, within the
 * cache window) with any describe or compile that names them, and a type
 * described once costs nothing the next time. A name the instance does not
 * publish is simply absent from the answer.
 */
export async function describeMovementLandings(input: {
  teamId: TeamId;
  audience: CatalogAudience;
  adapter: string;
  credentialName?: string;
  types: readonly string[];
}): Promise<Record<string, WalkedDescribedNode>> {
  if (input.types.length === 0) return {};
  const target = await resolveDescribeTarget(input);
  if ('note' in target) return {};
  const instance = await cachedAdapterInstance({
    adapterType: input.adapter,
    teamId: input.teamId,
    audience: input.audience,
    ...(target.credentialsId !== undefined ? { credentialsId: target.credentialsId } : {}),
    types: input.types,
  });
  const landings: Record<string, WalkedDescribedNode> = {};
  await Promise.all(
    input.types.map(async (name) => {
      const entry = instance.rawEntries.find((e) => e.typeId === name || e.displayName === name);
      if (!entry) return;
      const descriptor = await instance.describeType(entry.typeId).catch(() => null);
      if (descriptor) landings[name] = landingOf(descriptor);
    }),
  );
  return landings;
}

/**
 * Resolve a movement credential IMPORT name (the snapshot's `credentials`
 * key the editor sees) to its `external_service_credentials.id` for a team,
 * scoped to the adapter that names it — the same mapping `describeInstance`
 * uses. Returns null when the name is unknown or belongs to a different
 * adapter. The connect-affordance grant flow rides this so the editor can
 * pass the credential name it already has, never a raw id.
 */
export async function resolveCredentialIdByImportName(input: {
  teamId: TeamId;
  audience: CatalogAudience;
  adapter: string;
  credentialName: string;
}): Promise<string | null> {
  const manifests = await teamAdapterManifests(input.teamId, []);
  const credentialRows = await loadCredentialRows(input.teamId, input.audience);
  const credentialsByName = credentialImportNames({ rows: credentialRows, manifests });
  const row = credentialsByName[input.credentialName];
  if (!row || !row.adapters.includes(input.adapter)) return null;
  return row.id;
}

// ── DB helpers ──────────────────────────────────────────────────────────────

/**
 * The connections a person may use, and those of the libraries the file
 * imports that they may use: use on a library covers the connections it
 * reaches (and the libraries it imports in turn), so checking the import has
 * to see them. A library they may not use adds nothing, and neither does one
 * reached only through it. The file's own text never reaches beyond what the
 * person may use: a connection named in the file itself stays hidden from them
 * unless they hold it, and the save refuses it.
 */
async function withConnectionsOfLibraries(input: {
  teamId: TeamId;
  manifests: AdapterManifest[];
  usable: CredentialRow[];
  rootSource: string;
  /** Every file the import closure holds, by the name it is imported under. */
  libraries: ReadonlyMap<string, string>;
  principal: Principal;
}): Promise<CredentialRow[]> {
  const all = await loadCredentialRows(input.teamId, { for: 'run' });
  const byName = credentialImportNames({ rows: all, manifests: input.manifests });
  const named = (source: string) => constructionsOf(source).flatMap((ref) => (ref.credential === undefined ? [] : [ref.credential]));
  const ownNames = new Set(named(input.rootSource));
  const reachedFiles = new Set<string>();
  const reach = (source: string) => {
    for (const name of referencedFileImports(source)) {
      const imported = input.libraries.get(name);
      if (imported === undefined || reachedFiles.has(name)) continue;
      reachedFiles.add(name);
      reach(imported);
    }
  };
  for (const name of new Set(referencedFileImports(input.rootSource))) {
    const source = input.libraries.get(name);
    const library = source === undefined ? null : await getMovementRowByName({ teamId: input.teamId, name });
    if (source === undefined || library === null || !(await accessTo(input.principal, { target: { thing: 'automation', id: library.id }, verb: 'use' }))) continue;
    reachedFiles.add(name);
    reach(source);
  }
  const reached = new Set(
    [...reachedFiles].flatMap((name) => named(input.libraries.get(name) ?? '')).flatMap((name) => (ownNames.has(name) ? [] : [byName[name]?.id ?? ''])),
  );
  const have = new Set(input.usable.map((row) => row.id));
  return [...input.usable, ...all.filter((row) => reached.has(row.id) && !have.has(row.id))];
}

export async function loadCredentialRows(teamId: TeamId, audience: CatalogAudience): Promise<CredentialRow[]> {
  const usable =
    audience.for === 'run'
      ? undefined
      : await readableIds(audience.for, { thing: 'connection', teamIds: [teamId] });
  const rows = await getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('team_id', '=', teamId)
    .select(['id', 'name', 'type', 'created_at', 'app_id', 'declared_credential'])
    .orderBy('created_at', 'asc')
    .execute();
  return rows
    // Modern authoring surface: hide the legacy Slack app's credentials
    // — movements run on the "listen-fire" app, so only its Slack credentials are
    // offered here. Non-Slack credentials are unaffected.
    .filter((r) => !(r.type === ExternalServiceType.SLACK && isLegacyApp(r.app_id)))
    .filter((r) => usable === undefined || usable.has(r.id as unknown as string))
    .map((r) => ({
      id: r.id as unknown as string,
      name: r.name,
      type: r.type as string,
      // A remote module's provider credential: bound to its module and to the
      // declared credential it fills, both stored on the row.
      ...(typeof r.declared_credential === 'string' && typeof r.app_id === 'string'
        ? { module: { adapterType: r.app_id, credential: r.declared_credential } }
        : {}),
    }));
}
