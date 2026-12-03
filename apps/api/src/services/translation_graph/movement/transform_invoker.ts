// The production `through` / plugin-call invoker a movement run's host hands
// the engine: a plugin on a module line (BUILTIN_MODULES) is its module, run
// in process; a plugin a module the team installed serves is called on that
// module's server; any other is the TG transform registry, with the document
// store a plugin's fetched files land in. A plugin none of them serves fails
// by name: a run never reads a plugin it cannot find as no enrichment.

import type { TransformInvocationResult, TransformInvokeInput } from 'movement-engine/public/models';
import type { Costed, Priced } from 'movement-engine/public/host';
import type { FileRef } from 'movement-engine/public/adapter';

import type { WirePluginResultShape } from 'engine-contracts';

import { findPlugin } from 'movement-lang';
import { bundledPluginSpecNamed } from 'movement-engine/public/plugins';
import { runFields } from '../../../lib/llm_usage';
import { costEnvelopeMicrodollars, costSourceKey, isBudgetExhausted } from 'movement-engine/public/models';
import { DocumentService } from '../../document';
import { logger } from 'movement-engine/public/log';
import { documentStoreFileRef } from 'movement-engine/public/files';
import { registerBundledTransforms } from '../engine/transforms/register-bundled';
import { getTransform, type TransformImpl, type TransformInput, type TransformOutput } from '../engine/transforms/registry';
import { makeEphemeralPosition } from 'movement-engine/public/catalog';
import { BUILTIN_MODULES, builtinPluginModule, type BuiltinModuleTable } from '../adapters/builtin_modules';
import { storeArtifact } from './file_render';
import { PLUGIN_CALL_TIMEOUT_MS } from '../adapters/remote/read_server';
import { invokeTeamPlugin, teamPluginSet, type TeamPluginSet } from '../adapters/remote/team_plugins';

import type { TeamId } from '../../../generated/kysely/core/Team';
import type { InProcessPluginModule } from 'module-kit';

/** A plugin by either spelling: movement identifiers can't carry dashes, so a
 *  program writes `vc_url_retrieval` for a transform registered as
 *  `vc-url-retrieval`. */
function transformFor(plugin: string): TransformImpl | undefined {
  // Idempotent, and the invoker is the one consumer that needs the bodies: the
  // catalog reads the declarations, which need no registration.
  registerBundledTransforms();
  return getTransform(plugin) ?? getTransform(plugin.replace(/_/g, '-'));
}

/**
 * The production invoker — the TG transform registry, dispatched the same way
 * the TG engine's enrichment cycle dispatches transforms
 * (`kind: 'context-dependent'`, structural `properties` projected into
 * the context data block). Movement identifiers can't carry dashes, so
 * the underscore spelling resolves too (`vc_url_retrieval`).
 */
/** A plugin invoker as the host serves it, before the host meters it: a call
 *  past the budget throws `BudgetExhausted` here, and the host turns that into
 *  the refusal it answers the engine with. */
export interface TransformInvoker {
  invoke(input: Priced<TransformInvokeInput>): Promise<Costed<TransformInvocationResult>>;
}

/** A plugin no part of the platform serves for the team: not a bundled one,
 *  and no module the team installed declares it. */
export class UnknownPlugin extends Error {
  constructor(readonly plugin: string) {
    super(`No plugin \`${plugin}\` for this team: it isn't bundled, and no module this team installed serves it.`);
    this.name = 'UnknownPlugin';
  }
}

export const registryTransformInvoker: TransformInvoker = {
  async invoke({ plugin, config, extractedContext }): Promise<Costed<TransformInvocationResult>> {
    const impl = transformFor(plugin);
    if (!impl) throw new UnknownPlugin(plugin);

    const sourceNode = makeEphemeralPosition({
      data: {},
      originRef: {
        kind: 'transform',
        transformName: plugin,
        emissionIndex: 0,
        nodeId: 'movement-through-synthetic',
      },
    });

    // Dispatch the timing variant the plugin declares. A pre-extraction
    // plugin (dataDependency 'none', e.g. vc_url_retrieval) enriches the
    // source and rejects a context-dependent input; an extracted-context
    // plugin (e.g. linkedin_enrichment) reads the entity's fields so far.
    const input: TransformInput =
      impl.signature.dataDependency === 'none'
        ? { kind: 'pre-extraction', sourceNode, config }
        : { kind: 'context-dependent', sourceNode, config, extractedContext };

    let result: TransformOutput;
    try {
      result = await impl.run(input);
    } catch (error) {
      // Out of money is not "no enrichment": the run stops, as it would at a
      // model call made outside a plugin.
      if (isBudgetExhausted(error)) throw error;
      logger.warn('[movement:transform] plugin threw — no enrichment', {
        plugin,
        error,
        ...runFields(),
      });
      return {};
    }

    // Two ways a plugin's output reaches the following extraction: a
    // pre-extraction plugin carries the content it fetched on its edge
    // emissions' `text` (feeds the extractor as fresh source), and an
    // extracted-context plugin adds `properties` the next stage can read.
    const data: Record<string, unknown> = { ...(result.properties ?? {}) };
    const fetchedText = collectEmissionText(result.edges);
    const records = await emissionRecords(result.edges, plugin);

    const out: Costed<TransformInvocationResult> = {};
    if (fetchedText) out.text = fetchedText;
    if (Object.keys(data).length > 0) out.data = data;
    if (records.length > 0) out.records = records;
    if (result.outcome) out.outcome = result.outcome;
    // What the plugin says its own work cost, under its own name. Spend its
    // model calls and service clients report is metered where it happens,
    // under THEIR names — the envelope is for what nothing else priced.
    if (result.cost !== undefined) {
      out.cost = [
        {
          source: costSourceKey({ kind: 'plugin', name: plugin }),
          microdollars: costEnvelopeMicrodollars(result.cost),
        },
      ];
    }

    logger.info('[movement:transform] ran', {
      plugin,
      addedFields: Object.keys(data),
      fetchedChars: fetchedText?.length ?? 0,
      ...(result.outcome ? { outcome: result.outcome } : {}),
      ...runFields(),
    });

    return out;
  },
};

/** Pull the fetched text off a pre-extraction plugin's edge emissions
 *  (vc_url_retrieval's `vcUrl` records carry each fetched page's content
 *  on `text`) so it can feed the extraction that follows. */
function collectEmissionText(edges: TransformOutput['edges']): string | undefined {
  if (!edges) return undefined;
  const chunks: string[] = [];
  for (const emissions of Object.values(edges)) {
    for (const emission of Array.isArray(emissions) ? emissions : [emissions]) {
      const text = (emission.data as { text?: unknown } | null)?.text;
      if (typeof text === 'string' && text.trim()) chunks.push(text);
    }
  }
  return chunks.length > 0 ? chunks.join('\n\n') : undefined;
}

/**
 * A pre-extraction plugin's edge emissions as records, one per emission, in the
 * order emitted. A fetch that stored a document emits the document's id on
 * `file` — a storage detail no author can do anything with — so it is swapped
 * here for the file value itself, the same document-store file a `FILE()`
 * render produces. One lookup per invocation, however many documents it
 * stored.
 *
 * A document that can no longer be found drops the `file` and keeps the rest:
 * the page's text still reached the extraction, and the record says what it
 * can.
 */
async function emissionRecords(
  edges: TransformOutput['edges'],
  plugin: string,
): Promise<Array<Record<string, unknown>>> {
  if (!edges) return [];
  const emitted: Array<Record<string, unknown>> = [];
  for (const emissions of Object.values(edges)) {
    for (const emission of Array.isArray(emissions) ? emissions : [emissions]) {
      if (emission.data !== null && typeof emission.data === 'object') {
        emitted.push({ ...(emission.data as Record<string, unknown>) });
      }
    }
  }
  const documentIds = [
    ...new Set(emitted.flatMap((r) => (typeof r.file === 'string' ? [r.file] : []))),
  ];
  const files = await storedDocumentFiles(documentIds, plugin);
  return emitted.map((record) => {
    const { file, ...rest } = record;
    const ref = typeof file === 'string' ? files.get(file) : undefined;
    return ref !== undefined ? { ...rest, file: ref } : rest;
  });
}

/** Stored documents by id, as file values. The loads go through the document
 *  service's batching loader, so several ids are one query. */
async function storedDocumentFiles(ids: string[], plugin: string): Promise<Map<string, FileRef>> {
  const files = new Map<string, FileRef>();
  if (ids.length === 0) return files;
  const loaded = await Promise.allSettled(ids.map((id) => DocumentService.getById(id)));
  loaded.forEach((result, i) => {
    if (result.status === 'fulfilled') {
      files.set(
        ids[i],
        documentStoreFileRef({ objectUri: result.value.objectUri, name: result.value.description }),
      );
    } else {
      logger.warn('[movement:transform] stored document not found — its file is dropped', {
        plugin,
        documentId: ids[i],
        error: result.reason,
        ...runFields(),
      });
    }
  });
  return files;
}

/**
 * The invoker a run of `teamId` hands the engine: a plugin a module line
 * serves goes to that module, in process; one a module the team installed
 * serves goes to that module's server; every other to the registry.
 */
export function transformInvokerFor(teamId: TeamId, table: BuiltinModuleTable = BUILTIN_MODULES): TransformInvoker {
  // Read once per invoker, so one run sees one set of the team's plugins.
  let teamPlugins: Promise<TeamPluginSet> | undefined;
  const teamPluginsOnce = (): Promise<TeamPluginSet> => {
    teamPlugins ??= teamPluginSet(teamId).catch((error: unknown) => {
      teamPlugins = undefined;
      throw error;
    });
    return teamPlugins;
  };
  return {
    async invoke(input) {
      const module = builtinPluginModule(input.plugin, { teamId }, table);
      if (module !== undefined) return invokePluginModule(module, input, teamId);
      const set = await teamPluginsOnce();
      const found = findPlugin(set.specs, input.plugin);
      const key = found !== undefined && 'found' in found ? found.found.key : undefined;
      const owner = key !== undefined ? set.owners.get(key) : undefined;
      if (key === undefined || owner === undefined) return registryTransformInvoker.invoke(input);
      const answer = await invokeTeamPlugin({
        teamId,
        key,
        owner,
        config: input.config,
        extractedContext: input.extractedContext,
        timeoutMs: PLUGIN_CALL_TIMEOUT_MS,
      });
      return pluginAnswerResult(answer, { plugin: input.plugin, teamId });
    },
  };
}

/** One call of a plugin module, answered as the registry's plugins are, and a
 *  throw read as no enrichment unless the run is out of money. */
async function invokePluginModule(
  module: InProcessPluginModule,
  { plugin, config, extractedContext }: Priced<TransformInvokeInput>,
  teamId: TeamId,
): Promise<Costed<TransformInvocationResult>> {
  let answer;
  try {
    answer = await module.invoke({ name: bundledPluginSpecNamed(plugin)?.name ?? plugin, config, extractedContext });
  } catch (error) {
    if (isBudgetExhausted(error)) throw error;
    logger.warn('[movement:transform] plugin module threw — no enrichment', { plugin, error, ...runFields() });
    return {};
  }
  return pluginAnswerResult(answer, { plugin, teamId });
}

/** A module's answer to a plugin call, as a run reads it: what it added, the
 *  files it made stored for the team, and its own cost under its name. */
export async function pluginAnswerResult(
  answer: WirePluginResultShape,
  context: { plugin: string; teamId: TeamId },
): Promise<Costed<TransformInvocationResult>> {
  const { plugin, teamId } = context;
  const out: Costed<TransformInvocationResult> = {};
  if (answer.text !== undefined && answer.text !== '') out.text = answer.text;
  const made = await storedFiles(answer.files, teamId);
  if (answer.data !== undefined || made !== undefined) out.data = { ...answer.data, ...made };
  if (Object.keys(out.data ?? {}).length === 0) delete out.data;
  if (answer.warnings !== undefined && answer.warnings.length > 0) out.warnings = answer.warnings;
  if (answer.records !== undefined && answer.records.length > 0) out.records = answer.records;
  if (answer.outcome !== undefined) out.outcome = answer.outcome;
  if (answer.costMicrodollars !== undefined) {
    out.cost = [{ source: costSourceKey({ kind: 'plugin', name: plugin }), microdollars: answer.costMicrodollars }];
  }
  logger.info('[movement:transform] ran', { plugin, module: true, addedFields: Object.keys(out.data ?? {}), ...runFields() });
  return out;
}

/** The files a plugin made, stored under the team's key prefix, each as the
 *  file value that becomes the `data` field it is named by. */
async function storedFiles(
  files: WirePluginResultShape['files'],
  teamId: TeamId,
): Promise<Record<string, FileRef> | undefined> {
  if (files === undefined) return undefined;
  const stored: Record<string, FileRef> = {};
  for (const [field, file] of Object.entries(files)) {
    stored[field] = await storeArtifact({
      teamId,
      name: file.name ?? 'plugin-file',
      contentType: file.contentType ?? 'application/octet-stream',
      bytes: Buffer.from(file.base64, 'base64'),
    });
  }
  return stored;
}
