// What a team's connections are to the people who see them: which ones they
// are shown (locked or in full), the lines a program writes to use each, who
// alone may use one, and the libraries it is shared through. Read by both the
// old Connections payload and the Credentials page, so the two cannot disagree.

import { currentPrincipal } from 'principal';
import { credentialImportNames } from 'movement-engine/public/catalog';
import { neverAsAny } from 'movement-engine/public/types';
import { inboundRoutingAddress } from '@listen-fire/email';

import type { TeamId } from '../../generated/kysely/core/Team';

import { seenAmong, type Seen } from '../../interfaces/access_route';
import { seenOnlyBy } from '../access/decide';
import { librariesSharingConnections } from '../access/library_sharing';
import { connectWrittenAs } from '../translation_graph/adapters/builtin_modules';
import { resolveAdapterSlug } from '../translation_graph/adapters/registry';
import { listRemoteAdapters } from '../translation_graph/adapters/remote/store';
import { teamAdapterManifests } from '../translation_graph/adapters/team_manifests';
import { loadCredentialRows } from '../translation_graph/movement/catalog';
import { WHATSAPP_MOVEMENTS_NUMBER } from '../translation_graph/adapters/whatsapp';

const DEV_FIXTURE_NAME_RE = /^(Test |Dev Loop |Mock )/i;

/** Seed labels that leaked into the dev-loop DB before U1's seed rename; production never hides a name. */
export function isDevFixtureName(name: string): boolean {
  return process.env.NODE_ENV !== 'production' && DEV_FIXTURE_NAME_RE.test(name);
}

/** How a program reaches one connection. */
export interface ProgramUsage {
  /** The names a program imports it under (`import { <name> } from credentials`). */
  importNames: string[];
  /** Each `connect` a program writes with it. */
  connectLines: string[];
}

export interface ConnectionUsage extends ProgramUsage {
  /** Whether only the caller may use it. */
  onlyYou: boolean;
  /** The libraries (files that export) that name it. */
  sharedThrough: string[];
}

/** The connections the caller is shown: the ones they may use, and, to a team
 *  admin, every other one, locked. */
export async function seenConnections<T extends { id: string; name: string }>(
  rows: readonly T[],
  teamId: TeamId,
): Promise<Seen<T>[]> {
  return (await seenAmong(rows, { thing: 'connection', idOf: (row) => row.id, teamId })).filter(
    ({ item }) => !isDevFixtureName(item.name),
  );
}

/** Each `connect` a program writes with one credential: under each name it
 *  is imported by, one per module the language binds that name to (a team
 *  module's provider credential binds its module alone); and, for the server
 *  secret a team module was installed with, that module's own connect, which
 *  names no credential (installed is connected). */
export function connectLinesOf(credential: {
  imported: readonly { name: string; adapters: readonly string[] }[];
  secretOf: readonly string[];
}): string[] {
  const using = credential.imported.flatMap(({ name, adapters }) =>
    adapters.flatMap((adapter) => {
      const module = connectWrittenAs(adapter);
      return module === undefined ? [] : [`connect ${module} using ${name}`];
    }),
  );
  const installed = credential.secretOf.flatMap((adapter) => {
    const module = connectWrittenAs(adapter);
    return module === undefined ? [] : [`connect ${module}`];
  });
  return [...using, ...installed];
}

/**
 * By credential id, how a program reaches each of the team's credentials.
 * Computed with the movement catalog's own projection over every row the team
 * holds (a run's view: collision suffixes depend on the whole set), so the
 * page shows exactly what the language resolves.
 */
export async function programUsage(teamId: TeamId): Promise<Map<string, ProgramUsage>> {
  const [manifests, catalogRows, installs] = await Promise.all([
    teamAdapterManifests(teamId, []),
    loadCredentialRows(teamId, { for: 'run' }),
    listRemoteAdapters({ teamId }),
  ]);
  const imported = new Map<string, { name: string; adapters: readonly string[] }[]>();
  for (const [name, row] of Object.entries(credentialImportNames({ rows: catalogRows, manifests }))) {
    imported.set(row.id, [...(imported.get(row.id) ?? []), { name, adapters: row.adapters }]);
  }
  const secretOf = new Map<string, string[]>();
  for (const install of installs) {
    const secretId: string | null = install.credentials_id;
    if (secretId === null) continue;
    secretOf.set(secretId, [...(secretOf.get(secretId) ?? []), install.adapter_type]);
  }
  const ids = new Set([...imported.keys(), ...secretOf.keys()]);
  return new Map(
    [...ids].map((id) => [
      id,
      {
        importNames: (imported.get(id) ?? []).map(({ name }) => name),
        connectLines: connectLinesOf({ imported: imported.get(id) ?? [], secretOf: secretOf.get(id) ?? [] }),
      },
    ]),
  );
}

/** By credential id, how each of these connections the caller may use is used. */
export async function connectionUsage(teamId: TeamId, ids: readonly string[]): Promise<Map<string, ConnectionUsage>> {
  const [programs, onlyYours, sharedThrough] = await Promise.all([
    programUsage(teamId),
    seenOnlyBy(currentPrincipal(), { thing: 'connection', teamId, ids }),
    librariesSharingConnections(teamId),
  ]);
  return new Map(
    ids.map((id) => [
      id,
      {
        importNames: programs.get(id)?.importNames ?? [],
        connectLines: programs.get(id)?.connectLines ?? [],
        onlyYou: onlyYours.has(id),
        sharedThrough: sharedThrough.get(id) ?? [],
      },
    ]),
  );
}

/** A channel the deployment itself receives on: no credential row stands behind it. */
export type BuiltInChannel = {
  /** Stable key matching the trigger.kind for this built-in receiver. */
  kind: string;
  name: string;
  identifier: string;
  automationCount: number;
};

/** The deployment's own inbound email address or WhatsApp number, if it has one. */
export function builtInAddress(channel: 'email' | 'whatsapp'): string | null {
  switch (channel) {
    case 'email': {
      const address = inboundRoutingAddress();
      return address === null ? null : `${address.localPart}@${address.domain}`;
    }
    case 'whatsapp':
      return WHATSAPP_MOVEMENTS_NUMBER ?? null;
    default:
      return neverAsAny(channel);
  }
}

/**
 * Built-in source channels. Identifiers are the human-readable handles the
 * user hands out (the address the system listens on), not internal slugs.
 *
 * The email and WhatsApp ones are the DEPLOYMENT's own inbound address and
 * number, because that is what a user would be told to write to.
 */
export function builtInChannels(): BuiltInChannel[] {
  return [
    {
      kind: 'INBOUND_EMAIL',
      name: 'Email',
      identifier: builtInAddress('email') ?? 'no inbound address configured',
      automationCount: 0,
    },
    {
      kind: 'INBOUND_WHATSAPP',
      name: 'WhatsApp',
      identifier: builtInAddress('whatsapp') ?? 'no WhatsApp number configured',
      automationCount: 0,
    },
    { kind: 'WEB', name: 'Web upload', identifier: 'Upload via the UI', automationCount: 0 },
  ];
}

// A trigger of `kind` belongs to which built-in channel? CUSTOM_EMAIL /
// MAILGUN both fan into the built-in inbound email door; TWILIO into the
// WhatsApp number. Built-in kinds (INBOUND_EMAIL etc.) map to themselves.
const KIND_TO_CHANNEL: Record<string, string> = {
  INBOUND_EMAIL: 'INBOUND_EMAIL',
  INBOUND_WHATSAPP: 'INBOUND_WHATSAPP',
  WEB: 'WEB',
  CUSTOM_EMAIL: 'INBOUND_EMAIL',
  MAILGUN: 'INBOUND_EMAIL',
  TWILIO: 'INBOUND_WHATSAPP',
  // Model A slugs. A bare email adapter defaults to the built-in inbound
  // email door — which inbox a multi-inbox team uses is an inbound-config
  // concern, not the adapter identity (see the email-channel note).
  email: 'INBOUND_EMAIL',
  web: 'WEB',
  whatsapp: 'INBOUND_WHATSAPP',
};

/** The built-in channel (its `kind`) a trigger of this kind listens on, if any. */
export function channelOfTrigger(kind: string): string | undefined {
  return KIND_TO_CHANNEL[kind] ?? KIND_TO_CHANNEL[resolveAdapterSlug(kind)];
}
