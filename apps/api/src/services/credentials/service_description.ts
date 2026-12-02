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
import { connectMethodForType } from './connect_link';
import { connectFormSpecForType, type ConnectFormField } from './connect_form_spec';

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
  icon: { serviceType: string } | { letter: string };
  how: ConnectHow;
  /** Empty for sign-in only and made-by-listen-fire services. */
  fields: DescribedField[];
  /** Form-only help, from the spec. */
  guide: string[];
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

function typeSystemName(type: ExternalServiceType): string {
  return TYPE_LABELS[type] ?? type.split('_').map((word) => capitalised(word.toLowerCase())).join(' ');
}

/** A module's name for people: its manifest's display name, else its slug
 *  spoken as words (acme_crm becomes Acme CRM). */
export function moduleSystemName(adapterType: string, manifestDisplayName: string | null): string {
  if (manifestDisplayName !== null && manifestDisplayName !== '') return manifestDisplayName;
  return adapterType.split('_').filter((word) => word !== '').map(capitalised).join(' ');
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

/** The description of a built-in service type, or undefined when the type can
 *  only be connected from inside an automation (nothing to list). */
export function describeType(type: ExternalServiceType): ServiceDescription | undefined {
  const method = connectMethodForType(type);
  const base = {
    ref: { kind: 'type', type } as const,
    system: typeSystemName(type),
    icon: { serviceType: type },
  };
  switch (method) {
    case 'app-only':
      return undefined;
    case 'oauth':
      return { ...base, how: 'sign-in', fields: [], guide: [] };
    case 'intrinsic':
      return { ...base, how: 'made-by-listen-fire', fields: [], guide: [] };
    case 'handshake':
      return { ...base, how: 'shared-bot', fields: [], guide: [] };
    case 'key-entry': {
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

function declarationIn(manifest: unknown, declaredCredential: string): {
  displayName: string | null;
  declaration: WireCredentialDeclarationShape | undefined;
} {
  const parsed = InstallManifest.safeParse(manifest);
  if (!parsed.success) return { displayName: null, declaration: undefined };
  for (const declared of parsed.data.credentials ?? []) {
    const declaration = WireCredentialDeclaration.safeParse(declared);
    if (declaration.success && declaration.data.name === declaredCredential) {
      return { displayName: parsed.data.displayName ?? null, declaration: declaration.data };
    }
  }
  return { displayName: parsed.data.displayName ?? null, declaration: undefined };
}

/** The description of one credential a module declares. With no install, or a
 *  declaration the install no longer carries, it still names the service and
 *  asks for nothing, so a credential row left behind stays displayable. */
export function describeModuleCredential(
  install: { adapterType: string; manifest: unknown } | undefined,
  declaredCredential: string,
  adapterType: string,
): ServiceDescription {
  const { displayName, declaration } =
    install === undefined ? { displayName: null, declaration: undefined } : declarationIn(install.manifest, declaredCredential);
  const system = moduleSystemName(adapterType, displayName);
  const base = {
    ref: { kind: 'module', adapterType, declaredCredential } as const,
    system,
    icon: { letter: system.charAt(0).toUpperCase() },
    guide: [],
  };
  if (declaration === undefined) return { ...base, how: 'key', fields: [] };
  switch (declaration.kind) {
    case 'oauth2':
      return { ...base, how: 'sign-in', fields: [] };
    case 'static':
      return {
        ...base,
        how: 'key',
        fields: declaration.fields.map((field) => ({
          name: field.name,
          label: field.label ?? field.name,
          secret: field.secret ?? true,
          optional: field.optional ?? false,
          kind: 'text',
        })),
      };
    default:
      return neverAsAny(declaration);
  }
}

/** Every service a member can start a connection to: the connectable built-in
 *  types, then each credential the team's installed modules declare. */
export async function connectableServices(teamId: TeamId): Promise<ServiceDescription[]> {
  const types = Object.values(ExternalServiceType)
    // An installed module's secret is made through its own entry below.
    .filter((type) => type !== ExternalServiceType.REMOTE)
    .flatMap((type) => describeType(type) ?? []);
  const installs = await listRemoteAdapters({ teamId });
  const modules = installs.flatMap((row) => {
    const parsed = InstallManifest.safeParse(row.manifest);
    if (!parsed.success) return [];
    return (parsed.data.credentials ?? []).flatMap((declared) => {
      const declaration = WireCredentialDeclaration.safeParse(declared);
      if (!declaration.success) return [];
      return [describeModuleCredential(
        { adapterType: row.adapter_type, manifest: row.manifest },
        declaration.data.name,
        row.adapter_type,
      )];
    });
  });
  return [...types, ...modules];
}
