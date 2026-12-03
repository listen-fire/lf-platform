// What the Credentials page shows about each stored credential: the five facts
// a row carries (what it is, how it connects, which account, who set it, who
// may use it) and, for one credential, what it holds. Every fact comes from
// the service's description and the stored row; the page decides nothing.
//
// A secret never leaves: a field the description marks secret is returned by
// its label alone. A locked credential (one a team admin may see but not use)
// is opened for nothing: it answers with its access facts only.

import { currentPrincipal } from 'principal';
import { logger } from 'movement-engine/public/log';
import { neverAsAny } from 'movement-engine/public/types';
import { z } from 'zod';

import type { TeamId } from '../../generated/kysely/core/Team';
import type { ExternalServiceCredentialsId } from '../../generated/kysely/automations/ExternalServiceCredentials';
import type { Seen } from '../../interfaces/access_route';
import type { Grantee } from '../access/statement';

import ExternalServiceType from '../../generated/kysely/automations/ExternalServiceType';
import { apiBaseUrl } from '../../lib/api_base_url';
import { getAutomationsQb, getCoreQb } from '../../lib/kysely';
import { CredentialReconnectRequiredError, decryptToken } from '../../lib/credentials';
import { readableAmong } from '../../interfaces/access_route';
import { seenOnlyBy } from '../access/decide';
import { StatementStore } from '../access/statement';
import { builtInAddress, channelOfTrigger, programUsage, seenConnections } from '../connections/connection_usage';
import { movementsImportingCredential } from '../connections/credential_dependents';
import { builtInChannelUsable } from '../usable_built_ins';
import { listRemoteAdapters } from '../translation_graph/adapters/remote/store';
import { memberLabels } from './connect_link';
import { describeStoredCredential, type ConnectHow, type ServiceDescription } from './service_description';
import { arrivedByRetiredWay } from './app_id';

export type Users = { kind: 'team' } | { kind: 'only-you' } | { kind: 'people'; names: string[] } | { kind: 'not-you' };

export type SetBy = { kind: 'person'; name: string } | { kind: 'listen-fire' };

export interface CredentialRowFacts {
  id: string;
  name: string;
  system: string;
  icon: ServiceDescription['icon'];
  how: ConnectHow;
  /** The mailbox, workspace, account, URL host, or a module's first non-secret field. */
  identity: string | null;
  setBy: SetBy;
  /** ISO. */
  setAt: string;
  users: Users;
  locked: boolean;
}

export type BuiltInChannelName = 'email' | 'whatsapp';

export interface BuiltInRowFacts {
  channel: BuiltInChannelName;
  system: string;
  identity: string | null;
  how: 'built-in';
  users: { kind: 'team' };
}

export type ShownField =
  | { name: string; label: string; secret: true }
  | { name: string; label: string; secret: false; value: string | null };

export type CredentialAction = 'reconnect' | 'replace-key' | 'edit' | 'delete' | 'manage-sheets' | 'link-telegram';

export interface UsedBy {
  automations: { id: string; name: string }[];
  movements: { id: string; name: string }[];
}

export interface CredentialDetail extends CredentialRowFacts {
  /** Empty when locked. */
  fields: ShownField[];
  /** needs-reconnect for a row that cannot be read (a shell among them), or
   *  one that came through a way nothing reads any more. */
  status: 'signed-in' | 'needs-reconnect' | null;
  /** Gmail's granted scopes, as words. */
  permissions: string[] | null;
  /** Empty when locked. */
  programLines: string[];
  usedBy: UsedBy;
  actions: CredentialAction[];
  /** What Reconnect, Replace key and Edit build their form from: the way this
   *  credential was connected, which may not be the way its service connects
   *  now. Null when locked. */
  service: ServiceDescription | null;
  telegram?: { teamBotConnected: boolean; yourAccount: string | null };
}

export type BuiltInDetail = BuiltInRowFacts & { usedBy: UsedBy };

type StoredRow = {
  id: ExternalServiceCredentialsId;
  name: string;
  type: ExternalServiceType;
  credentials: Buffer | null;
  app_id: string | null;
  declared_credential: string | null;
  set_by_user_id: string | null;
  set_at: Date;
};

/** What a stored credential holds once opened: its stored payload, or nothing
 *  when it cannot be read. A shell (a row a team migration wrote without its
 *  secret) is unreadable by design; a row sealed elsewhere, or holding anything
 *  but a JSON object, by accident. Either way the row still lists, and needs
 *  reconnecting. */
type Opened = { readable: false } | { readable: true; payload: Readonly<Record<string, unknown>> };

/** One stored credential as the caller is shown it. */
type Read = { row: StoredRow; description: ServiceDescription; facts: CredentialRowFacts } & (
  | { locked: true }
  | { locked: false; opened: Opened }
);

const StoredPayload = z.record(z.string(), z.unknown());

async function opened(row: StoredRow): Promise<Opened> {
  try {
    const parsed = StoredPayload.safeParse(JSON.parse(await decryptToken(row.credentials, row.id)));
    if (parsed.success) return { readable: true, payload: parsed.data };
    logger.warn('[credentials] a stored credential is not an object; shown as needing reconnect', { credentialsId: row.id });
  } catch (err) {
    if (!(err instanceof CredentialReconnectRequiredError)) {
      logger.warn('[credentials] a stored credential could not be read; shown as needing reconnect', {
        credentialsId: row.id,
        reason: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  return { readable: false };
}

function storedText(payload: Readonly<Record<string, unknown>>, key: string): string | null {
  const value = payload[key];
  return typeof value === 'string' && value !== '' ? value : null;
}

// A URL can carry a key in its query, or a password before its host; neither
// is shown, so a non-secret URL field cannot leak one.
function shownUrl(url: string | null): string | null {
  if (url === null) return null;
  try {
    const shown = new URL(url);
    shown.username = '';
    shown.password = '';
    shown.search = '';
    shown.hash = '';
    return shown.toString();
  } catch {
    return null;
  }
}

/** A stored text as shown: anything that reads as a web address loses what
 *  could carry a key, whichever field holds it (a module's are all text). */
function shownText(value: string | null): string | null {
  return value !== null && isWebAddress(value) ? shownUrl(value) : value;
}

function isWebAddress(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function hostOf(url: string | null): string | null {
  if (url === null) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

function identityOf(read: { row: StoredRow; description: ServiceDescription; opened: Opened }): string | null {
  if (!read.opened.readable) return null;
  const { payload } = read.opened;
  if (read.description.ref.kind === 'module') {
    for (const field of read.description.fields) {
      const value = field.secret ? null : shownText(storedText(payload, field.name));
      if (value !== null) return value;
    }
    return null;
  }
  switch (read.row.type) {
    case ExternalServiceType.GOOGLE_GMAIL:
      return storedText(payload, 'mailbox');
    case ExternalServiceType.SLACK:
      return storedText(payload, 'teamName');
    case ExternalServiceType.GOOGLE:
      return storedText(payload, 'accountEmail');
    case ExternalServiceType.MCP:
      return hostOf(storedText(payload, 'url'));
    default:
      return null;
  }
}

/** Who may use each of these connections, as the caller reads it. */
async function usersOf(teamId: TeamId, ids: readonly string[]): Promise<Map<string, Users>> {
  const [lists, onlyYours] = await Promise.all([
    StatementStore.grantsAmong({ thing: 'connection', teamId, ids, verbs: ['use'] }),
    seenOnlyBy(currentPrincipal(), { thing: 'connection', teamId, ids }),
  ]);
  const named = (grantee: Grantee): string[] => {
    switch (grantee.kind) {
      case 'user':
        return [grantee.userId];
      case 'team':
        return [];
      default:
        return neverAsAny(grantee);
    }
  };
  const labels = await memberLabels([...lists.values()].flatMap((list) => list.flatMap(({ grantee }) => named(grantee))));
  return new Map(
    ids.map((id): [string, Users] => {
      const list = lists.get(id) ?? [];
      if (list.some(({ grantee }) => grantee.kind === 'team')) return [id, { kind: 'team' }];
      if (onlyYours.has(id)) return [id, { kind: 'only-you' }];
      const names = list.flatMap(({ grantee }) => named(grantee).map((userId) => labels.get(userId) ?? 'user'));
      return [id, { kind: 'people', names: [...new Set(names)].sort() }];
    }),
  );
}

function storedRows(teamId: TeamId) {
  return getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('team_id', '=', teamId)
    .select(['id', 'name', 'type', 'credentials', 'app_id', 'declared_credential', 'set_by_user_id', 'set_at'])
    .orderBy('name', 'asc');
}

/** These rows as the caller is shown them, in order; a row the caller may not see is left out. */
async function readRows(teamId: TeamId, rows: readonly StoredRow[]): Promise<Read[]> {
  const [seen, installs] = await Promise.all([seenConnections(rows, teamId), listRemoteAdapters({ teamId })]);
  const modules = installs.map((install) => ({ adapterType: install.adapter_type, manifest: install.manifest }));
  const usable = seen.flatMap(({ item, locked }) => (locked ? [] : [String(item.id)]));
  const [users, setters] = await Promise.all([
    usersOf(teamId, usable),
    memberLabels(seen.flatMap(({ item }) => (item.set_by_user_id === null ? [] : [item.set_by_user_id]))),
  ]);
  return Promise.all(
    seen.map(async ({ item: row, locked }: Seen<StoredRow>): Promise<Read> => {
      const description = describeStoredCredential(
        { type: row.type, appId: row.app_id, declaredCredential: row.declared_credential },
        modules,
      );
      const base = {
        id: String(row.id),
        name: row.name,
        system: description.system,
        icon: description.icon,
        how: description.how,
        setBy:
          row.set_by_user_id === null
            ? { kind: 'listen-fire' as const }
            : { kind: 'person' as const, name: setters.get(row.set_by_user_id) ?? 'user' },
        setAt: row.set_at.toISOString(),
      };
      if (locked) {
        return { row, description, locked, facts: { ...base, identity: null, users: { kind: 'not-you' }, locked } };
      }
      const open = await opened(row);
      const identity = identityOf({ row, description, opened: open });
      const facts = { ...base, identity, users: users.get(String(row.id)) ?? { kind: 'team' as const }, locked };
      return { row, description, locked, opened: open, facts };
    }),
  );
}

/** Every credential on the team the caller is shown, alphabetically. */
export async function credentialRows(teamId: TeamId): Promise<CredentialRowFacts[]> {
  return (await readRows(teamId, await storedRows(teamId).execute())).map(({ facts }) => facts);
}

/** The deployment's own channels, which no credential row stands behind. */
export function builtInRows(): BuiltInRowFacts[] {
  const rows: BuiltInRowFacts[] = [
    { channel: 'email', system: 'Email', identity: builtInAddress('email'), how: 'built-in', users: { kind: 'team' } },
    { channel: 'whatsapp', system: 'WhatsApp', identity: builtInAddress('whatsapp'), how: 'built-in', users: { kind: 'team' } },
  ];
  return rows.filter((row) => builtInChannelUsable(row.channel));
}

// The shown fields: every required one, and an optional one only once it holds
// something, so a key's optional extras do not crowd the one that matters.
function shownFields(description: ServiceDescription, open: Opened): ShownField[] {
  return description.fields.flatMap((field): ShownField[] => {
    const stored = open.readable ? storedText(open.payload, field.name) : null;
    if (field.optional && stored === null) return [];
    if (field.secret) return [{ name: field.name, label: field.label, secret: true }];
    return [{ name: field.name, label: field.label, secret: false, value: field.kind === 'url' ? shownUrl(stored) : shownText(stored) }];
  });
}

// A credential Listen-Fire made has no fields to fill, only the address its
// adapter calls: the base URL stored with it, or, with none stored, this
// deployment's own, which the adapter reads live (intrinsic_provision.ts).
function madeEndpoint(open: Opened): ShownField {
  const stored = open.readable ? shownUrl(storedText(open.payload, 'baseUrl')) : null;
  const value = stored === null ? (open.readable ? apiBaseUrl() : null) : stored.replace(/\/$/, '');
  return { name: 'baseUrl', label: 'Endpoint', secret: false, value };
}

function detailFields(description: ServiceDescription, open: Opened): ShownField[] {
  return description.how === 'made-by-listen-fire' ? [madeEndpoint(open)] : shownFields(description, open);
}

function connectActions(description: ServiceDescription): CredentialAction[] {
  switch (description.how) {
    case 'sign-in':
      return ['reconnect'];
    case 'key': {
      if (description.fields.length === 0) return [];
      const required = description.fields.filter((field) => !field.optional);
      return required.length === 1 && required[0]?.secret === true ? ['replace-key'] : ['edit'];
    }
    // Its key is never shown or typed; where it lives is edited.
    case 'made-by-listen-fire':
      return description.fields.length > 0 ? ['edit'] : [];
    case 'built-in':
      return [];
    case 'shared-bot':
      return ['link-telegram'];
    default:
      return neverAsAny(description.how);
  }
}

// An unreadable row offers what a healthy row of its kind does: putting the secret
// back is a reconnect or a key replace like any other.
function actionsOf(read: { row: StoredRow; description: ServiceDescription }): CredentialAction[] {
  return [
    ...connectActions(read.description),
    ...(read.row.type === ExternalServiceType.GOOGLE ? (['manage-sheets'] as const) : []),
    'delete',
  ];
}

const GMAIL_SCOPE_WORDS: Readonly<Record<string, string>> = {
  'https://mail.google.com/': 'full access',
  'https://www.googleapis.com/auth/gmail.readonly': 'read',
  'https://www.googleapis.com/auth/gmail.send': 'send',
  'https://www.googleapis.com/auth/gmail.compose': 'drafts',
  'https://www.googleapis.com/auth/gmail.labels': 'labels',
  'https://www.googleapis.com/auth/gmail.modify': 'modify',
  'https://www.googleapis.com/auth/gmail.metadata': 'metadata',
  'https://www.googleapis.com/auth/gmail.insert': 'insert',
  'https://www.googleapis.com/auth/gmail.settings.basic': 'settings',
};

const GrantedScopes = z.object({ grantedScopes: z.array(z.string()) });

// Only Gmail stores what a sign-in granted. A scope with no word (the sign-in's
// own identity scopes) says nothing about the mailbox and is left out.
function permissionsOf(row: StoredRow, open: Opened): string[] | null {
  if (row.type !== ExternalServiceType.GOOGLE_GMAIL || !open.readable) return null;
  const granted = GrantedScopes.safeParse(open.payload);
  if (!granted.success) return null;
  return [...new Set(granted.data.grantedScopes.flatMap((scope) => GMAIL_SCOPE_WORDS[scope] ?? []))];
}

/** The viewer's own Telegram link on this team, if they have made one. */
async function yourTelegramAccount(teamId: TeamId): Promise<string | null> {
  const userId = currentPrincipal().userId;
  if (userId === undefined) return null;
  const primary = await getCoreQb(['user_email'])
    .selectFrom('user_email')
    .where((eb) => eb(eb.cast<string>('user_id', 'text'), '=', userId.toLowerCase()))
    .where('is_primary', '=', true)
    .select(['email'])
    .executeTakeFirst();
  if (primary === undefined) return null;
  const linked = await getAutomationsQb(['telegram_identity'])
    .selectFrom('telegram_identity')
    .where('team_id', '=', teamId)
    .where('email', '=', String(primary.email).toLowerCase())
    .select(['telegram_user_id'])
    .executeTakeFirst();
  // The link stores no Telegram username to show.
  return linked === undefined ? null : 'Linked';
}

/** The automations listening through this credential and the movements importing it, that the caller may read. */
async function usedByOf(
  teamId: TeamId,
  credential: { id: ExternalServiceCredentialsId; importNames: string[] },
): Promise<UsedBy> {
  const { id, importNames } = credential;
  const [triggers, movements] = await Promise.all([
    getAutomationsQb(['trigger'])
      .selectFrom('trigger')
      .where('team_id', '=', teamId)
      .where('credentials_id', '=', id)
      .select(['id', 'name', 'movement_id'])
      .orderBy('name', 'asc')
      .execute(),
    getAutomationsQb(['movement'])
      .selectFrom('movement')
      .where('team_id', '=', teamId)
      .select(['id', 'name', 'validity_status', 'source'])
      .orderBy('name', 'asc')
      .execute(),
  ]);
  const [readableTriggers, readableMovements] = await Promise.all([
    readableAmong(triggers, { automationOf: (trigger) => trigger.movement_id, teamIds: [teamId] }),
    readableAmong(movements, { automationOf: (movement) => movement.id, teamIds: [teamId] }),
  ]);
  const importing = movementsImportingCredential(
    readableMovements.map((movement) => ({
      id: String(movement.id),
      name: movement.name,
      validityStatus: movement.validity_status,
      source: movement.source,
    })),
    importNames,
  );
  return {
    automations: readableTriggers.map((trigger) => ({ id: String(trigger.id), name: trigger.name })),
    movements: importing.map((movement) => ({ id: movement.id, name: movement.name })),
  };
}

/** One credential as the caller is shown it, or undefined when they are shown no such credential. */
export async function credentialDetail(teamId: TeamId, id: string): Promise<CredentialDetail | undefined> {
  // Compared as text, so an id that is not a uuid is simply not found.
  const rows = await storedRows(teamId)
    .where((eb) => eb(eb.cast<string>('id', 'text'), '=', id))
    .execute();
  const [read] = await readRows(teamId, rows);
  if (read === undefined) return undefined;
  if (read.locked) {
    return {
      ...read.facts,
      fields: [],
      status: null,
      permissions: null,
      programLines: [],
      usedBy: { automations: [], movements: [] },
      actions: [],
      service: null,
    };
  }
  const program = (await programUsage(teamId)).get(String(read.row.id));
  const usedBy = await usedByOf(teamId, { id: read.row.id, importNames: program?.importNames ?? [] });
  const usable = read.opened.readable && !arrivedByRetiredWay({ type: read.row.type, appId: read.row.app_id });
  const status = !usable ? 'needs-reconnect' : read.description.how === 'sign-in' ? 'signed-in' : null;
  return {
    ...read.facts,
    fields: detailFields(read.description, read.opened),
    status,
    permissions: permissionsOf(read.row, read.opened),
    programLines: program?.connectLines ?? [],
    usedBy,
    actions: actionsOf(read),
    service: read.description,
    ...(read.row.type === ExternalServiceType.TELEGRAM
      ? { telegram: { teamBotConnected: read.opened.readable, yourAccount: await yourTelegramAccount(teamId) } }
      : {}),
  };
}

const CHANNEL_KIND: Readonly<Record<BuiltInChannelName, string>> = {
  email: 'INBOUND_EMAIL',
  whatsapp: 'INBOUND_WHATSAPP',
};

/** One built-in channel, with the automations the caller may read that listen on it. Undefined for a channel this deployment cannot use. */
export async function builtInDetail(teamId: TeamId, channel: BuiltInChannelName): Promise<BuiltInDetail | undefined> {
  const facts = builtInRows().find((row) => row.channel === channel);
  if (facts === undefined) return undefined;
  const triggers = await getAutomationsQb(['trigger'])
    .selectFrom('trigger')
    .where('team_id', '=', teamId)
    .select(['id', 'name', 'kind', 'movement_id'])
    .orderBy('name', 'asc')
    .execute();
  const listening = triggers.filter((trigger) => channelOfTrigger(trigger.kind) === CHANNEL_KIND[channel]);
  const readable = await readableAmong(listening, { automationOf: (trigger) => trigger.movement_id, teamIds: [teamId] });
  return {
    ...facts,
    usedBy: { automations: readable.map((trigger) => ({ id: String(trigger.id), name: trigger.name })), movements: [] },
  };
}
