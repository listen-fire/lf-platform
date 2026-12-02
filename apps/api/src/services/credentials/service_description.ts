// One description per service: everything the Credentials page shows about a
// service (its name, icon, how it is connected, the fields to fill, the
// guide) is decided here, once, on the server. Built-in types read the form
// spec and the live connect method; installed modules read their own
// declaration. The page renders what this returns and decides nothing.

import { z } from 'zod';
import { WireCredentialDeclaration, type WireCredentialDeclarationShape } from 'engine-contracts';

import ExternalServiceType from '../../generated/kysely/automations/ExternalServiceType';
import type { TeamId } from '../../generated/kysely/core/Team';
import { neverAsAny } from 'movement-engine/public/types';
import { listRemoteAdapters } from '../translation_graph/adapters/remote/store';
import { connectMethodForType, isOAuthConnectableType } from './connect_link';
import { connectFormSpecForType, gmailFormSpec, type ConnectFormField } from './connect_form_spec';
import { gmailConnectMethod } from '../../adapters/gmail/connect_method';
import { attioCredentialWay, gmailCredentialShape } from './app_id';
import { fillableFields, remoteModuleSignInRedirectUri } from './remote_module_connect';
import { importableNameFrom } from './credential_name';

export type ConnectHow = 'sign-in' | 'key' | 'made-by-listen-fire' | 'built-in' | 'shared-bot';

export type ServiceRef =
  | { kind: 'type'; type: ExternalServiceType }
  | { kind: 'module'; adapterType: string; declaredCredential: string };

export interface DescribedField {
  name: string;
  label: string;
  secret: boolean;
  optional: boolean;
  kind: 'text' | 'url';
  placeholder?: string;
  help?: string;
}

export interface ServiceDescription {
  ref: ServiceRef;
  /** The service's name as a person says it: "Gmail", "Acme CRM". */
  system: string;
  /** What the form names a new credential until a person types another: one a
   *  program can import, as google_drive. */
  defaultName: string;
  icon: { serviceType: string } | { letter: string };
  how: ConnectHow;
  /** Empty for a sign-in only service; a made-by-listen-fire service's one
   *  optional field is where it lives. */
  fields: DescribedField[];
  /** Form-only help, from the spec. */
  guide: string[];
  /** A second way in beside signing in: the same service connected by pasting
   *  something the sign-in would otherwise obtain. */
  alternative?: { fields: DescribedField[]; guide: string[] };
}

const TYPE_LABELS: Record<string, string> = {
  AFFINITY: 'Affinity',
  AIRTABLE: 'Airtable',
  ATTIO: 'Attio',
  NATIVE_VALUATIONS: 'Listen-Fire Valuations',
  DEALROOM: 'Dealroom',
  DROPBOX: 'Dropbox',
  EVERTRACE: 'Evertrace',
  GOOGLE: 'Google Drive',
  GOOGLE_GMAIL: 'Gmail',
  GRANOLA: 'Granola',
  MCP: 'MCP server',
  MAILGUN: 'Mailgun',
  SLACK: 'Slack',
  TWILIO: 'Twilio',
};

const ACRONYMS: ReadonlySet<string> = new Set(['crm', 'erp', 'api', 'hr', 'sms', 'mcp', 'cms', 'sso']);

function capitalised(word: string): string {
  return ACRONYMS.has(word) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1);
}

export function typeSystemName(type: ExternalServiceType): string {
  return TYPE_LABELS[type] ?? type.split('_').map((word) => capitalised(word.toLowerCase())).join(' ');
}

/** A module's name for people: its manifest's display name, else its slug
 *  spoken as words (acme_crm becomes Acme CRM). */
export function moduleSystemName(adapterType: string, manifestDisplayName: string | null): string {
  if (manifestDisplayName !== null && manifestDisplayName !== '') return manifestDisplayName;
  return adapterType.split('_').filter((word) => word !== '').map(capitalised).join(' ');
}

/** What every description of a built-in type starts from. */
function typeBase(type: ExternalServiceType) {
  const system = typeSystemName(type);
  return {
    ref: { kind: 'type', type } as const,
    system,
    defaultName: importableNameFrom(system),
    icon: { serviceType: type },
  };
}

function describedField(field: ConnectFormField): DescribedField {
  return {
    name: field.name,
    label: field.label,
    secret: field.secret,
    optional: field.optional,
    kind: field.kind,
    ...(field.placeholder !== undefined ? { placeholder: field.placeholder } : {}),
    ...(field.help !== undefined ? { help: field.help } : {}),
  };
}

/** Where a credential Listen-Fire makes lives: blank is this deployment. */
export const MADE_ENDPOINT: DescribedField = {
  name: 'baseUrl',
  label: 'Endpoint',
  secret: false,
  optional: true,
  kind: 'url',
};

// What a person needs to know before signing in, where the provider's own page
// will not tell them.
const SIGN_IN_GUIDE: Partial<Record<ExternalServiceType, string[]>> = {
  [ExternalServiceType.GOOGLE_GMAIL]: [
    'Sign in as the mailbox itself, not as yourself: the account you pick is the mailbox automations read and answer.',
  ],
  [ExternalServiceType.SLACK]: [
    'Listen-Fire joins a public channel the first time it posts there.',
    'To use a private channel, add the Listen-Fire app to it first: Integrations, then Add apps, or /invite.',
  ],
};

function signInGuide(type: ExternalServiceType): string[] {
  return SIGN_IN_GUIDE[type] ?? [];
}

// Only Gmail pairs a sign-in with a pasted entry. Elsewhere a form spec under
// the oauth method is not offered at all (Attio's is the fallback for a
// deployment with no OAuth app), so the spec's presence alone says nothing.
function pastedAlternative(type: ExternalServiceType): Pick<ServiceDescription, 'alternative'> {
  if (type !== ExternalServiceType.GOOGLE_GMAIL) return {};
  const spec = gmailFormSpec('oauth');
  if (spec === undefined) return {};
  return { alternative: { fields: spec.fields.map(describedField), guide: spec.guide ?? [] } };
}

/** The description of a built-in service type, or undefined when the type can
 *  only be connected from inside an automation (nothing to list). */
export function describeType(type: ExternalServiceType): ServiceDescription | undefined {
  const method = connectMethodForType(type);
  const base = typeBase(type);
  switch (method) {
    case 'app-only':
      return undefined;
    case 'oauth':
      return { ...base, how: 'sign-in', fields: [], guide: signInGuide(type), ...pastedAlternative(type) };
    case 'intrinsic':
      return { ...base, how: 'made-by-listen-fire', fields: [MADE_ENDPOINT], guide: [] };
    case 'handshake':
      return { ...base, how: 'shared-bot', fields: [], guide: [] };
    case 'key-entry': {
      // Gmail set to sign in, with no OAuth client registered, falls back to
      // its pasted refresh token, which only that missing client can redeem.
      if (type === ExternalServiceType.GOOGLE_GMAIL && gmailConnectMethod() === 'oauth') return undefined;
      const spec = connectFormSpecForType(type);
      return {
        ...base,
        how: 'key',
        fields: (spec?.fields ?? []).map(describedField),
        guide: spec?.guide ?? [],
      };
    }
    default:
      return neverAsAny(method);
  }
}

const InstallManifest = z.object({
  displayName: z.string().optional(),
  credentials: z.array(z.unknown()).optional(),
});

/** What an install's manifest declares, with its display name; a manifest or
 *  declaration this platform cannot read is left out. */
function readInstall(manifest: unknown): {
  displayName: string | null;
  declarations: WireCredentialDeclarationShape[];
} {
  const parsed = InstallManifest.safeParse(manifest);
  if (!parsed.success) return { displayName: null, declarations: [] };
  const declarations = (parsed.data.credentials ?? []).flatMap((declared) => {
    const declaration = WireCredentialDeclaration.safeParse(declared);
    return declaration.success ? [declaration.data] : [];
  });
  return { displayName: parsed.data.displayName ?? null, declarations };
}

/** The description of one credential a module declares. With no install, or a
 *  declaration the install no longer carries, it still names the service and
 *  asks for nothing, so a credential row left behind stays displayable. */
export function describeModuleCredential(input: {
  install: { adapterType: string; manifest: unknown } | undefined;
  adapterType: string;
  declaredCredential: string;
}): ServiceDescription {
  const { install, adapterType, declaredCredential } = input;
  const { displayName, declarations } =
    install === undefined ? { displayName: null, declarations: [] } : readInstall(install.manifest);
  const declaration = declarations.find((declared) => declared.name === declaredCredential);
  const system = moduleSystemName(adapterType, displayName);
  const base = {
    ref: { kind: 'module', adapterType, declaredCredential } as const,
    system,
    defaultName: importableNameFrom(adapterType),
    icon: { letter: system.charAt(0).toUpperCase() },
    guide: [],
  };
  if (declaration === undefined) return { ...base, how: 'key', fields: [] };
  const fields = fillableFields(declaration).map((field): DescribedField => ({
    name: field.name,
    label: field.label ?? field.name,
    secret: field.secret ?? true,
    optional: field.optional ?? false,
    kind: 'text',
  }));
  switch (declaration.kind) {
    case 'oauth2':
      // The provider refuses a sign-in that returns anywhere its app does not list.
      return {
        ...base,
        how: 'sign-in',
        fields,
        guide: [`The provider's OAuth app lists ${remoteModuleSignInRedirectUri()} as a redirect URL.`],
      };
    case 'static':
      return { ...base, how: 'key', fields };
    default:
      return neverAsAny(declaration);
  }
}

/** One installed module, as a stored credential's description reads it. */
export interface InstalledModule {
  adapterType: string;
  manifest: unknown;
}

/**
 * The description a stored credential is shown with. Unlike `describeType` it
 * always answers: a row this deployment could no longer create (its sign-in
 * app unconfigured here, its module uninstalled) still lists.
 *   - a module's provider credential: that module's declaration;
 *   - the secret a module was installed with: the module's name, set in Settings;
 *   - a Gmail mailbox or an Attio workspace: the way its `app_id` records,
 *     whatever this deployment uses now (an unmarked Attio row falls through);
 *   - any other row: its type's live description, else how the type connects
 *     anywhere (sign-in for a provider with a sign-in app, a key otherwise).
 */
export function describeStoredCredential(
  row: { type: ExternalServiceType; appId: string | null; declaredCredential: string | null },
  installs: readonly InstalledModule[],
): ServiceDescription {
  const install = installs.find((installed) => installed.adapterType === row.appId);
  if (row.appId !== null && row.declaredCredential !== null) {
    return describeModuleCredential({ install, adapterType: row.appId, declaredCredential: row.declaredCredential });
  }
  if (row.type === ExternalServiceType.REMOTE && row.appId !== null) {
    const system = moduleSystemName(row.appId, install === undefined ? null : readInstall(install.manifest).displayName);
    return {
      ref: { kind: 'type', type: row.type },
      system,
      defaultName: importableNameFrom(row.appId),
      icon: { letter: system.charAt(0).toUpperCase() },
      how: 'key',
      fields: [],
      guide: [],
    };
  }
  if (row.type === ExternalServiceType.GOOGLE_GMAIL) return describeStoredGmail(row.appId);
  const attio = row.type === ExternalServiceType.ATTIO ? describeStoredAttio(row.appId) : undefined;
  if (attio !== undefined) return attio;
  const live = describeType(row.type);
  if (live !== undefined) return live;
  const signIn = isOAuthConnectableType(row.type);
  return {
    ...typeBase(row.type),
    how: signIn ? 'sign-in' : 'key',
    fields: signIn ? [] : (connectFormSpecForType(row.type)?.fields ?? []).map(describedField),
    guide: [],
  };
}

// A Gmail row records its way in its own column: a delegated mailbox was named
// (a key-like form with the address), a mailbox was signed into, or it is a
// row of the retired per-user sign-in, which nothing reads. That last is
// connected again the way this deployment connects a mailbox now, which writes
// its way down (appIdForArrival).
function describeStoredGmail(appId: string | null): ServiceDescription {
  const base = typeBase(ExternalServiceType.GOOGLE_GMAIL);
  const signIn: ServiceDescription = {
    ...base,
    how: 'sign-in',
    fields: [],
    guide: signInGuide(ExternalServiceType.GOOGLE_GMAIL),
    ...pastedAlternative(ExternalServiceType.GOOGLE_GMAIL),
  };
  const shape = gmailCredentialShape(appId);
  switch (shape) {
    case 'delegated': {
      const spec = gmailFormSpec('delegated');
      return { ...base, how: 'key', fields: (spec?.fields ?? []).map(describedField), guide: spec?.guide ?? [] };
    }
    case 'oauth':
      return signIn;
    case null:
      return describeType(ExternalServiceType.GOOGLE_GMAIL) ?? signIn;
    default:
      return neverAsAny(shape);
  }
}

// An Attio row records its way in `app_id` when it is written; a row from
// before has no record, and undefined sends it to the type's description.
function describeStoredAttio(appId: string | null): ServiceDescription | undefined {
  const base = typeBase(ExternalServiceType.ATTIO);
  const way = attioCredentialWay(appId);
  switch (way) {
    case 'sign-in':
      return { ...base, how: 'sign-in', fields: [], guide: [] };
    case 'pasted-token': {
      const spec = connectFormSpecForType(ExternalServiceType.ATTIO);
      return { ...base, how: 'key', fields: (spec?.fields ?? []).map(describedField), guide: spec?.guide ?? [] };
    }
    case null:
      return undefined;
    default:
      return neverAsAny(way);
  }
}

/** The description of a built-in type a member can start a connection to, or
 *  undefined. An installed module's secret is not one: it is made with its
 *  install, and the module's own credentials are offered by declaration. */
export function describeConnectableType(type: ExternalServiceType): ServiceDescription | undefined {
  return type === ExternalServiceType.REMOTE ? undefined : describeType(type);
}

/** Every service a member can start a connection to: the connectable built-in
 *  types, then each credential the team's installed modules declare. */
export async function connectableServices(teamId: TeamId): Promise<ServiceDescription[]> {
  const types = Object.values(ExternalServiceType).flatMap((type) => describeConnectableType(type) ?? []);
  const installs = await listRemoteAdapters({ teamId });
  const modules = installs.flatMap((row) =>
    readInstall(row.manifest).declarations.map((declaration) =>
      describeModuleCredential({
        install: { adapterType: row.adapter_type, manifest: row.manifest },
        adapterType: row.adapter_type,
        declaredCredential: declaration.name,
      }),
    ),
  );
  return [...types, ...modules];
}
