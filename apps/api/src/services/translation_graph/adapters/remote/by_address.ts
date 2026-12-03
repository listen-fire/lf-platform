// A team's modules by their address: what a server offers before it is
// installed, the install itself, and refreshing or removing one. Every entry
// reads the server again: nothing here trusts an earlier preview, and what is
// stored is what the server answered, never what a person typed about it.

import { protocolMinorOf, type WireManifestResultShape } from 'engine-contracts';
import { z } from 'zod';
import { pluginProgramName } from 'movement-engine/public/plugins';
import type { PluginSpec } from 'movement-lang';

import ExternalServiceType from '../../../../generated/kysely/automations/ExternalServiceType';
import type { TeamId } from '../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../generated/kysely/core/User';
import type { Grantee } from '../../../access/statement';

import { connectionUnseen } from '../../../../interfaces/access_route';
import { getAutomationsQb } from '../../../../lib/kysely';
import type { HostLookup } from '../../../../lib/net/public_address';
import { publicFetch } from '../../../../lib/net/public_fetch';
import type { CatalogAudience } from '../../movement/audience';
import { pluginArgTypeText, pluginCall, pluginImportLine, pluginOutputText, pluginSignature } from '../../movement/plugin_text';
import { loadRemoteAdapterSecret } from '../resolve';
import { installRemoteAdapterFromManifest } from './install';
import { dependentAutomations, type Dependents } from './dependents';
import { RemoteAdapterManifestFile, RemoteAdapterManifestInput } from './manifest';
import { moduleKindOf, moduleProblems, type HeldModule, type ModuleProblem } from './module_checks';
import { readModuleManifest, type ServerAddress, type ServerReadFailure } from './read_server';
import { teamPluginSpecsOf } from './plugin_specs_check';
import { deleteRemoteAdapter, getRemoteAdapter, listRemoteAdapters, upsertRemoteAdapter, type RemoteAdapterRow } from './store';
import { forgetTeamPlugins } from './team_plugins';

export interface OfferedPlugin {
  /** As a program calls it after the package's import line: `words.isShort`. */
  call: string;
  /** The call with its arguments, as a program writes it: `words.isShort(text)`. */
  signature: string;
  description: string | null;
  args: { name: string; type: string; required: boolean }[];
  output: string | null;
  priced: boolean;
}

export interface ModuleOffer {
  slug: string;
  description: string | null;
  /** `2.N`; a manifest that states no minor reads 0. */
  protocol: string;
  /** What the module offers as a system movements listen to and act on; null for a module that only serves plugins. */
  connections: { triggers: string[]; methods: string[] } | null;
  plugins: { package: string; importLine: string; plugins: OfferedPlugin[] } | null;
}

export type ModulePreview = { ok: true; offer: ModuleOffer; problems: ModuleProblem[] } | { ok: false; failure: ServerReadFailure };

/** Why a module was not installed or refreshed: the server could not be read,
 *  or it was read and what it offers may not be. */
export class ModuleRefused extends Error {
  readonly problems: ModuleProblem[] | undefined;
  readonly failure: ServerReadFailure | undefined;

  constructor(refusal: { problems: ModuleProblem[] } | { failure: ServerReadFailure }) {
    super('failure' in refusal ? refusal.failure.message : refusal.problems.map((problem) => problem.message).join(' '));
    this.name = 'ModuleRefused';
    this.problems = 'problems' in refusal ? refusal.problems : undefined;
    this.failure = 'failure' in refusal ? refusal.failure : undefined;
  }
}

/** Where a read looks and how, when it is not the process's: a test of what
 *  production refuses supplies its environment and name resolver. */
export interface ReadSeams {
  env?: Readonly<Record<string, string | undefined>>;
  lookup?: HostLookup;
}

function readOptions(teamId: TeamId, seams: ReadSeams) {
  return {
    teamId,
    ...(seams.env !== undefined || seams.lookup !== undefined
      ? { fetch: publicFetch({ ...(seams.env !== undefined ? { env: seams.env } : {}), ...(seams.lookup !== undefined ? { lookup: seams.lookup } : {}) }) }
      : {}),
  };
}

const StoredPackage = z.object({ plugins: z.object({ package: z.string(), plugins: z.array(z.object({ name: z.string() })).optional() }).optional() });

/** The team's rows by what a new module is held against. A row whose manifest
 *  no longer parses still holds its slug. */
async function heldBy(teamId: TeamId): Promise<HeldModule[]> {
  const rows = await listRemoteAdapters({ teamId });
  return rows.map((row) => {
    const stored = StoredPackage.safeParse(row.manifest);
    return {
      slug: row.adapter_type,
      packageTag: stored.success ? (stored.data.plugins?.package ?? null) : null,
      pluginNames: stored.success ? (stored.data.plugins?.plugins ?? []).map((plugin) => pluginProgramName(plugin.name)) : [],
    };
  });
}

/** A package's plugins as a page offers them, rendered from their specs. */
export function offeredPlugins(packageTag: string, specs: Record<string, PluginSpec>): OfferedPlugin[] {
  return Object.entries(specs).map(([key, spec]): OfferedPlugin => {
    const required = new Set(spec.requiredArgs ?? []);
    return {
      call: pluginCall(packageTag, { key, spec }),
      signature: pluginSignature(packageTag, { key, spec }),
      description: spec.description ?? null,
      args: spec.args.map((name) => ({ name, type: pluginArgTypeText(spec.argTypes?.[name]), required: required.has(name) })),
      output: pluginOutputText(spec.output),
      priced: spec.priced,
    };
  });
}

function offerOf(manifest: WireManifestResultShape): ModuleOffer {
  const declared = manifest.plugins;
  return {
    slug: manifest.adapterType,
    description: manifest.description ?? null,
    protocol: `2.${protocolMinorOf(manifest)}`,
    connections: moduleKindOf(manifest) === 'plugin' ? null : { triggers: manifest.supportedTriggers, methods: manifest.methods },
    plugins:
      declared === undefined
        ? null
        : { package: declared.package, importLine: pluginImportLine(declared.package), plugins: offeredPlugins(declared.package, teamPluginSpecsOf(declared)) },
  };
}

/** Why the connection an install mints its secret into may not take its name.
 *  Installing replaces a connection of that name, so only the module's own
 *  install secret, left behind when it was removed, may be replaced, and only
 *  by a caller who may use it. Any other would leave its owner unconnected. */
async function connectionNameProblem(input: { teamId: TeamId; slug: string; name: string }): Promise<ModuleProblem | undefined> {
  const sameName = await getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('team_id', '=', input.teamId)
    .where('name', '=', input.name)
    .select(['id', 'type', 'app_id', 'declared_credential'])
    .executeTakeFirst();
  if (sameName === undefined) return undefined;
  const ownInstallSecret = sameName.type === ExternalServiceType.REMOTE && sameName.app_id === input.slug && sameName.declared_credential === null;
  if (!ownInstallSecret) {
    return { kind: 'connection-name-taken', message: `Your team already has a connection called "${input.name}"; choose another name.` };
  }
  if (await connectionUnseen(sameName.id)) {
    return { kind: 'connection-name-taken', message: `The name "${input.name}" is taken by a connection you may not use; choose another name.` };
  }
  return undefined;
}

/** What stops the module read at an address being installed under `displayName`. */
async function installProblems(manifest: WireManifestResultShape, input: { teamId: TeamId; displayName?: string }): Promise<ModuleProblem[]> {
  const problems = moduleProblems(manifest, { held: await heldBy(input.teamId) });
  const slug = manifest.adapterType;
  const named = await connectionNameProblem({ teamId: input.teamId, slug, name: input.displayName ?? slug });
  return named === undefined ? problems : [...problems, named];
}

/** What the server at `server` offers, and what would stop it being installed under `displayName`. */
export async function previewModule(input: { teamId: TeamId; server: ServerAddress; displayName?: string }): Promise<ModulePreview> {
  const read = await readModuleManifest(input.server, readOptions(input.teamId, {}));
  if (!read.ok) return read;
  return { ok: true, offer: offerOf(read.manifest), problems: await installProblems(read.manifest, input) };
}

/** What a person typed about a module rather than read from its server: its
 *  name, its handbook chapter and its icon. The wire carries none of them, so
 *  a refresh keeps them from the stored row. */
const TypedByHand = RemoteAdapterManifestFile.pick({ displayName: true, handbookSection: true, vocabulary: true });
type TypedByHand = z.infer<typeof TypedByHand>;

/** The file a read manifest is stored as: the server's own answer, at the
 *  address it was read from. Keys the file schema does not know are dropped. */
export function installableManifest(
  wire: WireManifestResultShape,
  at: { baseUrl: string; authStrategy: ServerAddress['authStrategy']; typed?: TypedByHand },
): RemoteAdapterManifestInput {
  return RemoteAdapterManifestInput.parse({
    ...wire,
    baseUrl: at.baseUrl,
    authStrategy: at.authStrategy,
    ...at.typed,
  });
}

export async function installModuleByAddress(input: {
  teamId: TeamId;
  userId: UserId;
  server: ServerAddress;
  displayName?: string;
  use: readonly Grantee[];
}): Promise<{ slug: string }> {
  const read = await readModuleManifest(input.server, readOptions(input.teamId, {}));
  if (!read.ok) throw new ModuleRefused({ failure: read.failure });
  const problems = await installProblems(read.manifest, input);
  if (problems.length > 0) throw new ModuleRefused({ problems });
  const slug = read.manifest.adapterType;

  await installRemoteAdapterFromManifest({
    teamId: input.teamId,
    userId: input.userId,
    manifest: installableManifest(read.manifest, {
      baseUrl: input.server.baseUrl,
      authStrategy: input.server.authStrategy,
      ...(input.displayName !== undefined ? { typed: { displayName: input.displayName } } : {}),
    }),
    secret: input.server.secret,
    use: input.use,
    fetchedAt: new Date(),
  });
  forgetTeamPlugins(input.teamId);
  return { slug };
}

type HeldRead =
  | { ok: true; row: RemoteAdapterRow; credentialsId: string; read: Awaited<ReturnType<typeof readModuleManifest>> }
  | { ok: false; failure: ServerReadFailure };

/** The module's server asked again at its stored address, with its stored secret. */
async function readHeld(input: { teamId: TeamId; slug: string }, seams: ReadSeams): Promise<HeldRead> {
  const row = await getRemoteAdapter({ teamId: input.teamId, adapterType: input.slug });
  if (row === null) throw new Error(`Your team has no module called "${input.slug}".`);
  const credentialsId: string | null = row.credentials_id;
  if (credentialsId === null) {
    return { ok: false, failure: { kind: 'secret-refused', message: 'This module has no secret to ask its server with yet. Connect it first.' } };
  }
  const strategy = RemoteAdapterManifestFile.shape.authStrategy.parse(row.auth_strategy);
  const secret = await loadRemoteAdapterSecret(credentialsId, input.teamId, input.slug);
  const read = await readModuleManifest({ baseUrl: row.base_url, authStrategy: strategy, secret }, readOptions(input.teamId, seams));
  return { ok: true, row, credentialsId, read };
}

/** What a refresh would store: the server's answer now, at the module's own
 *  address, keeping what was typed about it by hand. */
function refreshedManifest(row: RemoteAdapterRow, wire: WireManifestResultShape): RemoteAdapterManifestFile {
  const typed = TypedByHand.safeParse(row.manifest);
  const manifest = installableManifest(wire, {
    baseUrl: row.base_url,
    authStrategy: RemoteAdapterManifestFile.shape.authStrategy.parse(row.auth_strategy),
    ...(typed.success ? { typed: typed.data } : {}),
  });
  return { ...manifest, protocolVersion: wire.protocolVersion };
}

/** What the module's server offers now, what would stop it replacing what is
 *  stored, and which saved automations it would break (present when the read
 *  succeeded). */
export async function previewRefresh(
  input: { teamId: TeamId; slug: string; audience: CatalogAudience },
  seams: ReadSeams = {},
): Promise<ModulePreview & { dependents?: Dependents }> {
  const held = await readHeld(input, seams);
  if (!held.ok) return held;
  if (!held.read.ok) return held.read;
  const dependents = await dependentAutomations({
    teamId: input.teamId,
    slug: input.slug,
    proposed: refreshedManifest(held.row, held.read.manifest),
    audience: input.audience,
  });
  return {
    ok: true,
    offer: offerOf(held.read.manifest),
    problems: moduleProblems(held.read.manifest, { held: await heldBy(input.teamId), refreshing: input.slug }),
    dependents,
  };
}

/** Which saved automations removing the module would break. */
export async function previewRemoval(input: { teamId: TeamId; slug: string; audience: CatalogAudience }): Promise<{ dependents: Dependents }> {
  const row = await getRemoteAdapter({ teamId: input.teamId, adapterType: input.slug });
  if (row === null) throw new Error(`Your team has no module called "${input.slug}".`);
  return {
    dependents: await dependentAutomations({
      teamId: input.teamId,
      slug: input.slug,
      proposed: null,
      audience: input.audience,
    }),
  };
}

/** Store what the module's server answers now, at the module's own address
 *  and connection, keeping what was typed about it by hand. A refused refresh
 *  leaves the stored row as it was. */
export async function refreshModule(input: { teamId: TeamId; slug: string }, seams: ReadSeams = {}): Promise<void> {
  const held = await readHeld(input, seams);
  if (!held.ok) throw new ModuleRefused({ failure: held.failure });
  if (!held.read.ok) throw new ModuleRefused({ failure: held.read.failure });
  const problems = moduleProblems(held.read.manifest, { held: await heldBy(input.teamId), refreshing: input.slug });
  if (problems.length > 0) throw new ModuleRefused({ problems });

  const manifest = refreshedManifest(held.row, held.read.manifest);
  await upsertRemoteAdapter({
    teamId: input.teamId,
    manifest: { ...manifest, credentialsId: held.credentialsId },
    fetchedAt: new Date(),
  });
  forgetTeamPlugins(input.teamId);
}

/** Remove the module from the team. Its connection stays: the secret is the team's own. */
export async function removeModule(input: { teamId: TeamId; slug: string }): Promise<void> {
  await deleteRemoteAdapter({ teamId: input.teamId, adapterType: input.slug });
  forgetTeamPlugins(input.teamId);
}
