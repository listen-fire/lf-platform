import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import type { ConnectMethod } from '../../../services/credentials/connect_link';
import type { SchemaTypeDescriptor } from 'movement-engine/public/catalog';

import { getAutomationsQb, getQb } from '../../../lib/kysely';
import { currentContext } from '../../../services/context';
import { trpc } from '../trpc';
import { userProcedure as sharedUserProcedure } from '../procedures';
import { services } from '../../../adapters/registry';
import { decryptToken, encryptToken } from '../../../lib/credentials';
import { ClaimRefusedError, claimPendingCredentials } from '../../../lib/pendingCredentials';
import { bindFlowToUser, extractStateFromUrl } from '../../../lib/oauthFlows';
import { slackCredsParser } from '../../../adapters/slack/webApi/apiClient';
import { affinityCredsParser } from '@listen-fire/affinity/api_client';
import { airtableCredsParser } from '../../../adapters/airtable/apiClient';
import { attioCredsParser, getAttioClient } from '../../../adapters/attio/apiClient';
import { googleCredsParser } from '../../../adapters/google/authClient';
import {
  connectGmailByRefreshToken,
  gmailCredsParser,
  gmailDelegatedCredsParser,
  gmailRefreshTokenCredsParser,
  validateGmailMailbox,
} from '../../../adapters/gmail/apiClient';
import { gmailConnectMethod } from '../../../adapters/gmail/connect_method';
import { dropboxCredsParser } from '../../../adapters/dropbox/authClient';
import { nativeValuationsCredsParser } from '../../../services/translation_graph/adapters/native_valuations';
import {
  connectFormSpecForType,
  gmailFormSpec,
  granolaCredsParser,
  type ConnectFormSpec,
} from '../../../services/credentials/connect_form_spec';
import { evertraceCredsParser } from '@listen-fire/evertrace/api_client';
import { dealroomCredsParser } from '@listen-fire/dealroom/api_client';
import { mcpCredsParser } from '../../../services/translation_graph/adapters/mcp';
import {
  credentialIdentifier,
  persistCredential,
  updateStoredCredential,
} from '../../../services/credentials/persist_credential';
import { appIdForArrival } from '../../../services/credentials/app_id';
import { deleteCredential, forgetCachedClients } from '../../../services/credentials/delete_credential';
import { intrinsicProvisionerForType, rebasedIntrinsicCredentials } from '../../../services/credentials/intrinsic_provision';
import { connectMethodForType, isOAuthConnectableType, startConnectOAuth } from '../../../services/credentials/connect_link';
import {
  connectableServices,
  describeConnectableType,
  describeStoredCredential,
  typeSystemName,
  type ConnectHow,
  type ServiceDescription,
} from '../../../services/credentials/service_description';
import {
  beginRemoteModuleReconnect,
  beginRemoteModuleSignIn,
  createStaticRemoteModuleCredential,
  staticRemoteModuleFields,
} from '../../../services/credentials/remote_module_connect';
import { listRemoteAdapters } from '../../../services/translation_graph/adapters/remote/store';
import { neverAsAny } from 'movement-engine/public/types';
import { isTestHarnessTeam, injectFakeBaseUrl } from '../../../lib/recording';
import { resolveAdapter } from '../../../services/translation_graph/adapters/resolve';
import { hasAdapter } from '../../../services/translation_graph/adapters/registry';
import {
  schemaRefSchema,
  adapterTypeForRef,
  credentialsIdFromRef,
} from 'movement-engine/public/catalog';
import { TeamId } from '../../../generated/kysely/core/Team';
import { UserId } from '../../../generated/kysely/core/User';
import { ExternalServiceCredentialsId } from '../../../generated/kysely/automations/ExternalServiceCredentials';
import ExternalServiceType from '../../../generated/kysely/automations/ExternalServiceType';
import { EXEMPT, USE_CONNECTION, connectionUnseen, decidesEach, usableAmong } from '../../access_route';
import { GranteesInput } from '../../../services/access/stated_input';
import { reportingRefusals, useForNewConnection } from './connection_creation';
import {
  builtInDetail,
  builtInRows,
  credentialDetail,
  credentialRows,
  type BuiltInDetail,
  type BuiltInRowFacts,
  type CredentialDetail,
  type CredentialRowFacts,
} from '../../../services/credentials/credential_facts';

/** A connection the caller may not use is answered as one that does not exist. */
function connectionNotFound(id: string): TRPCError {
  return new TRPCError({ code: 'NOT_FOUND', message: `No connection ${id}.` });
}

function maybeFakeCreds<T extends Record<string, unknown>>(creds: T, serviceType: string): T {
  const ctx = currentContext();
  if (!isTestHarnessTeam(ctx.user.teamId)) return creds;
  return injectFakeBaseUrl(creds, serviceType) as T;
}

/** Gmail answered that this mailbox or token cannot be connected. */
class GmailRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GmailRefusedError';
  }
}

/**
 * What a Gmail save actually stores, checked live first.
 *
 * The connect-LINK forms (connect_form_spec.ts) check before storing anything;
 * the in-app modal skipped it, so a wrong address — or one this installation's
 * GMAIL_MAILBOX_ALLOWLIST does not name — only failed the first time a run
 * tried to use it. The same functions run here, so the two save paths can never
 * drift.
 *
 * Three things can arrive, and each is checked as itself: a typed mailbox
 * address (the delegated form), the claimed payload of a sign-in, and a pasted
 * refresh token. The last is the only one that RESOLVES to something else —
 * Google answers with the mailbox and the scopes, and that is what gets stored.
 */
async function gmailCredentialToStore(credentials: unknown): Promise<unknown> {
  const pasted = gmailRefreshTokenCredsParser.safeParse(credentials);
  if (pasted.success) {
    const entry = maybeFakeCreds(pasted.data, 'GOOGLE_GMAIL');
    const resolved = await connectGmailByRefreshToken({
      refreshToken: entry.refreshToken,
      ...(entry.baseUrl !== undefined ? { baseUrl: entry.baseUrl } : {}),
    });
    if (!resolved.ok) throw new GmailRefusedError(resolved.message);
    return resolved.credentials;
  }

  const verdict = await validateGmailMailbox(
    maybeFakeCreds(gmailCredsParser.parse(credentials), 'GOOGLE_GMAIL'),
  );
  if (!verdict.ok) {
    throw new GmailRefusedError(verdict.message);
  }
  return credentials;
}

/** `gmailCredentialToStore`, with Gmail's refusal answered as a refusal of the request. */
async function checkedGmail(credentials: unknown): Promise<unknown> {
  try {
    return await gmailCredentialToStore(credentials);
  } catch (error) {
    if (error instanceof GmailRefusedError) throw badRequest(error.message);
    throw error;
  }
}

const TypeRefInput = z.object({ kind: z.literal('type'), type: z.nativeEnum(ExternalServiceType) });
const ModuleRefInput = z.object({ kind: z.literal('module'), adapterType: z.string(), declaredCredential: z.string() });

/** What the credential form sends: the fields typed, a finished sign-in to
 *  claim, or, for a credential Listen-Fire makes, at most where it lives. */
const EntryInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('fields'), values: z.record(z.string(), z.string()) }),
  z.object({ kind: z.literal('claim'), claimToken: z.string() }),
  z.object({ kind: z.literal('made-by-listen-fire'), baseUrl: z.string().url().optional() }),
]);
type Entry = z.infer<typeof EntryInput>;

function badRequest(message: string): TRPCError {
  return new TRPCError({ code: 'BAD_REQUEST', message });
}

function connectedBy(how: ConnectHow): string {
  switch (how) {
    case 'sign-in':
      return 'is connected by signing in';
    case 'key':
      return 'is connected by entering its key';
    case 'made-by-listen-fire':
      return 'is made by Listen-Fire';
    case 'built-in':
      return 'is built in';
    case 'shared-bot':
      return 'is connected through the team bot';
    default:
      return neverAsAny(how);
  }
}

/** Refuses an entry the service's description does not offer: what the form
 *  showed is the only way in, whatever the request says. */
function refuseEntryNotOffered(description: ServiceDescription, entry: Entry): void {
  const refused = `${description.system} ${connectedBy(description.how)}`;
  switch (entry.kind) {
    case 'fields':
      if (description.alternative !== undefined) return;
      if (description.how !== 'key') throw badRequest(`${refused}, not by entering fields.`);
      if (description.fields.length === 0) throw badRequest(`${description.system} has nothing to enter here.`);
      return;
    case 'claim':
      if (description.how !== 'sign-in') throw badRequest(`${refused}, not by signing in.`);
      return;
    case 'made-by-listen-fire':
      if (description.how !== 'made-by-listen-fire') throw badRequest(`${refused}, not made by Listen-Fire.`);
      return;
    default:
      neverAsAny(entry);
  }
}

// Gmail's two forms ask for different things (a mailbox address, a refresh
// token), and a stored mailbox keeps the form of the way it was connected.
function entryFormSpec(type: ExternalServiceType, description: ServiceDescription): ConnectFormSpec | undefined {
  if (type === ExternalServiceType.GOOGLE_GMAIL) return gmailFormSpec(description.how === 'key' ? 'delegated' : 'oauth');
  return connectFormSpecForType(type);
}

/** The typed values as the form's parser reads them; a refusal names each field by its label. */
function parsedFields(spec: ConnectFormSpec, values: Record<string, string>): unknown {
  try {
    return spec.parse(values);
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    const labelOf = (path: readonly PropertyKey[]) =>
      spec.fields.find((field) => field.name === path[0])?.label ?? path.map(String).join('.');
    throw badRequest(error.issues.map((issue) => `${labelOf(issue.path)}: ${issue.message}`).join('; '));
  }
}

/**
 * What a change leaves a credential's fields as. Secrets are never shown, so
 * a form cannot send back what it was never given: a field the change leaves
 * out keeps its stored value, and one sent empty is cleared, which only an
 * optional field may be. Anything sent that is not one of the fields is passed
 * on, for the parser to drop or refuse.
 */
function changedValues(
  fields: readonly { name: string; label: string; optional: boolean }[],
  stored: Record<string, string>,
  entered: Record<string, string>,
): Record<string, string> {
  const cleared = fields.filter((field) => !field.optional && entered[field.name]?.trim() === '');
  if (cleared.length > 0) {
    throw badRequest(`${cleared.map((field) => field.label).join(', ')} cannot be cleared: it is required.`);
  }
  const listed = new Set(fields.map((field) => field.name));
  const values = Object.fromEntries(Object.entries(entered).filter(([name]) => !listed.has(name)));
  for (const field of fields) {
    const sent = entered[field.name];
    const kept = sent === undefined ? stored[field.name] : sent.trim() === '' ? undefined : sent;
    if (kept !== undefined) values[field.name] = kept;
  }
  return values;
}

/**
 * The text values a stored credential holds, which a change keeps for the
 * fields it leaves out. A row that cannot be read (stored without its secret,
 * or under a key since lost) keeps nothing: the change is what replaces it.
 */
async function storedValues(row: { credentials: Buffer | null }, id: string): Promise<Record<string, string>> {
  let decrypted: unknown;
  try {
    decrypted = JSON.parse(await decryptToken(row.credentials, id));
  } catch {
    return {};
  }
  const stored = z.record(z.string(), z.unknown()).safeParse(decrypted);
  if (!stored.success) return {};
  return Object.fromEntries(
    Object.entries(stored.data).flatMap(([name, value]) => (typeof value === 'string' ? [[name, value]] : [])),
  );
}

/** What typed fields store, checked as the connect link's key form checks them.
 *  A change passes what is stored, to keep the fields it leaves out. */
async function enteredCredentials(input: {
  type: ExternalServiceType;
  description: ServiceDescription;
  entered: Record<string, string>;
  stored: Record<string, string> | undefined;
}): Promise<unknown> {
  const { type, description, entered, stored } = input;
  const spec = entryFormSpec(type, description);
  if (spec === undefined) throw badRequest(`${description.system} has nothing to enter here.`);
  const values = stored === undefined ? entered : changedValues(spec.fields, stored, entered);
  const parsed = parsedFields(spec, values);
  // Gmail's own check also reaches a test harness team's fake Google.
  if (type === ExternalServiceType.GOOGLE_GMAIL) return checkedGmail(parsed);
  if (spec.validate === undefined) return parsed;
  const verdict = await spec.validate(parsed);
  if (!verdict.ok) throw badRequest(verdict.message);
  return verdict.credentials ?? parsed;
}

/** What a finished sign-in stores, claimed by the person who signed in. */
async function claimedCredentials(type: ExternalServiceType, claimToken: string): Promise<unknown> {
  let claimed: unknown;
  try {
    claimed = await claimPendingCredentials(claimToken, currentContext().user.id);
  } catch (error) {
    if (!(error instanceof ClaimRefusedError)) throw error;
    switch (error.reason) {
      case 'unknown':
        throw badRequest('This sign-in has expired or was already used: sign in again.');
      case 'not-yours':
        throw new TRPCError({ code: 'FORBIDDEN', message: 'This sign-in belongs to somebody else.' });
      default:
        return neverAsAny(error.reason);
    }
  }
  return type === ExternalServiceType.GOOGLE_GMAIL ? checkedGmail(claimed) : claimed;
}

/** What a built-in service stores for an entry it offers. A Listen-Fire made
 *  credential is minted on create and only moved on change, and a change keeps
 *  what is stored for the fields it leaves out, so the caller says which. */
async function typeCredentials(input: {
  type: ExternalServiceType;
  description: ServiceDescription;
  entry: Entry;
  stored: Record<string, string> | undefined;
  made(baseUrl: string | undefined): Promise<unknown>;
}): Promise<unknown> {
  const { type, description, entry } = input;
  refuseEntryNotOffered(description, entry);
  switch (entry.kind) {
    case 'fields':
      return enteredCredentials({ type, description, entered: entry.values, stored: input.stored });
    case 'claim':
      return claimedCredentials(type, entry.claimToken);
    case 'made-by-listen-fire':
      return input.made(entry.baseUrl);
    default:
      return neverAsAny(entry);
  }
}

// A module's sign-in stores its credential itself when the provider sends the
// member back, so there is never a sign-in to claim or anything to make.
function moduleFieldsEntry(entry: Entry): Record<string, string> {
  if (entry.kind !== 'fields') {
    throw badRequest("A module's credential is entered as its fields; one it signs in to is created by its sign-in.");
  }
  return entry.values;
}

/** A credential the caller may use, with the description it is shown with; one
 *  they may not use is answered as one that does not exist. */
async function usableStoredCredential(teamId: TeamId, id: string) {
  if (await connectionUnseen(id)) throw connectionNotFound(id);
  const row = await getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('id', '=', id as ExternalServiceCredentialsId)
    .where('team_id', '=', teamId)
    .select(['type', 'name', 'credentials', 'app_id', 'declared_credential'])
    .executeTakeFirst();
  if (row === undefined) throw connectionNotFound(id);
  const installs = (await listRemoteAdapters({ teamId })).map((install) => ({
    adapterType: install.adapter_type,
    manifest: install.manifest,
  }));
  const description = describeStoredCredential(
    { type: row.type, appId: row.app_id, declaredCredential: row.declared_credential },
    installs,
  );
  return { row, description };
}

/** A built-in type's sign-in address, bound to the caller, or unavailable when
 *  this deployment has no sign-in app for it. */
async function startTypeSignIn(type: ExternalServiceType, userId: string): Promise<{ url: string } | { unavailable: true }> {
  if (!isOAuthConnectableType(type)) throw badRequest(`${typeSystemName(type)} is not connected by signing in.`);
  const url = await startConnectOAuth(type);
  if (url === undefined) return { unavailable: true };
  const state = extractStateFromUrl(url);
  if (state === undefined) throw new Error(`The ${type} sign-in address carries no state to come back by.`);
  bindFlowToUser(state, userId);
  return { url };
}

/** How a stored credential arrived, as its `app_id` records it where the payload cannot tell. */
function arrivalOf(entry: Entry): 'signed-in' | 'entered' {
  return entry.kind === 'claim' ? 'signed-in' : 'entered';
}

/**
 * The credential + connected-system surface (M-24): everything the live
 * automations UI needs from the retired `pipelineConfiguration` grab-bag —
 * the vault CRUD, the per-provider OAuth connect URLs, the adapter
 * introspection the movement editor's schema formulas run on, and the
 * single-firing detail the activity view opens.
 *
 * `pipelineConfiguration` merges this router in so the legacy apps/app UI
 * keeps resolving `views.pipelineConfiguration.*` until it is deleted.
 */
const credentialsRouter = (procedure: typeof trpc.procedure) => {
  const userProcedure = sharedUserProcedure(procedure);

  return trpc.router({
    getCredentials: userProcedure.query(async () => {
      const ctx = currentContext();
      const credentials = await getAutomationsQb(['external_service_credentials'])
        .selectFrom('external_service_credentials')
        .where('team_id', '=', ctx.user.teamId as TeamId)
        .select(['id', 'name', 'type', 'credentials', 'identifier'])
        .orderBy('name', 'asc')
        .execute();

      const usable = await usableAmong(credentials, { connectionOf: (c) => c.id, teamIds: [ctx.user.teamId] });
      return usable.map((c) => ({
        id: c.id,
        name: c.name,
        type: c.type,
      }));
    }),

    /** Every credential the caller is shown, and the deployment's built-in channels: the Credentials page's list. */
    list: userProcedure.query(async (): Promise<{ credentials: CredentialRowFacts[]; builtIns: BuiltInRowFacts[] }> => {
      const teamId = currentContext().user.teamId as TeamId;
      return { credentials: await credentialRows(teamId), builtIns: builtInRows() };
    }),

    /** One credential's detail pane. A locked credential answers with its access facts only. */
    detail: userProcedure.input(z.object({ id: z.string() })).query(async ({ input }): Promise<CredentialDetail> => {
      const detail = await credentialDetail(currentContext().user.teamId as TeamId, input.id);
      if (detail === undefined) throw connectionNotFound(input.id);
      return detail;
    }),

    /** One built-in channel's detail pane. */
    builtInDetail: userProcedure
      .input(z.object({ channel: z.enum(['email', 'whatsapp']) }))
      .query(({ input }): Promise<BuiltInDetail> => builtInDetail(currentContext().user.teamId as TeamId, input.channel)),

    /** Every service the credential form can connect, each with the description the form is built from. */
    services: userProcedure.query(
      (): Promise<ServiceDescription[]> => connectableServices(currentContext().user.teamId as TeamId),
    ),

    /**
     * Start a sign-in at the service's provider, bound to the caller; the
     * sign-in comes back as a claim for `create` or `change`. A module's
     * sign-in stores its credential itself when it completes, so it is named,
     * and its use list decided, now. Signing in again to an existing
     * credential (`replaces`, a reconnect) is decided as `change` is, and a
     * module's rewrites that credential in place when it completes.
     */
    startSignIn: userProcedure
      .input(
        z.union([
          z.object({ service: TypeRefInput }),
          z.object({
            service: ModuleRefInput,
            name: z.string().trim(),
            use: GranteesInput.optional(),
            fields: z.record(z.string(), z.string()).optional(),
          }),
          z.object({ replaces: z.string(), fields: z.record(z.string(), z.string()).optional() }),
        ]),
      )
      .mutation(async ({ input }): Promise<{ url: string } | { unavailable: true }> => {
        const ctx = currentContext();
        if ('replaces' in input) {
          const teamId = ctx.user.teamId as TeamId;
          const { row, description } = await usableStoredCredential(teamId, input.replaces);
          if (description.how !== 'sign-in') {
            throw badRequest(`${description.system} ${connectedBy(description.how)}, not by signing in.`);
          }
          const { ref } = description;
          if (ref.kind === 'type') return startTypeSignIn(ref.type, ctx.user.id);
          const fields = changedValues(description.fields, await storedValues(row, input.replaces), input.fields ?? {});
          const { url, state } = await reportingRefusals(() =>
            beginRemoteModuleReconnect({
              teamId,
              userId: ctx.user.id as UserId,
              credentialsId: input.replaces,
              adapterType: ref.adapterType,
              declaredCredential: ref.declaredCredential,
              fields,
            }),
          );
          bindFlowToUser(state, ctx.user.id);
          return { url };
        }
        if ('name' in input) {
          // Decided now: the provider's callback that stores the credential has no caller.
          const use = await useForNewConnection({ teamId: ctx.user.teamId, use: input.use });
          const { url, state } = await reportingRefusals(() =>
            beginRemoteModuleSignIn({
              teamId: ctx.user.teamId as TeamId,
              userId: ctx.user.id as UserId,
              adapterType: input.service.adapterType,
              declaredCredential: input.service.declaredCredential,
              name: input.name,
              use,
              ...(input.fields !== undefined ? { fields: input.fields } : {}),
            }),
          );
          bindFlowToUser(state, ctx.user.id);
          return { url };
        }
        return startTypeSignIn(input.service.type, ctx.user.id);
      }),

    /** Create a credential from what the form entered, signed into or asked Listen-Fire to make. */
    create: userProcedure
      .input(
        z.object({
          service: z.discriminatedUnion('kind', [TypeRefInput, ModuleRefInput]),
          name: z.string().trim().min(1),
          use: GranteesInput.optional(),
          entry: EntryInput,
        }),
      )
      .mutation(async ({ input }): Promise<{ id: string }> => {
        const ctx = currentContext();
        const teamId = ctx.user.teamId as TeamId;
        const userId = ctx.user.id as UserId;
        const use = await useForNewConnection({ teamId: ctx.user.teamId, use: input.use });
        const { service, entry, name } = input;
        switch (service.kind) {
          case 'module': {
            const fields = moduleFieldsEntry(entry);
            const { credentialsId } = await reportingRefusals(() =>
              createStaticRemoteModuleCredential({
                teamId,
                userId,
                adapterType: service.adapterType,
                declaredCredential: service.declaredCredential,
                name,
                use,
                fields,
              }),
            );
            return { id: credentialsId };
          }
          case 'type': {
            const description = describeConnectableType(service.type);
            if (description === undefined) throw badRequest(`${typeSystemName(service.type)} cannot be connected here.`);
            const credentials = await typeCredentials({
              type: service.type,
              description,
              entry,
              stored: undefined,
              made: async (baseUrl) => {
                const provisioner = intrinsicProvisionerForType(service.type);
                if (provisioner === undefined) throw new Error(`No intrinsic provisioner is registered for ${service.type}`);
                return (await provisioner.provision({ teamId, userId, credentialName: name, baseUrl })).credentials;
              },
            });
            const appId = appIdForArrival(service.type, arrivalOf(entry));
            const id = await reportingRefusals(() =>
              persistCredential({
                teamId,
                userId,
                name,
                type: service.type,
                credentials,
                use,
                ...(appId !== undefined ? { appId } : {}),
              }),
            );
            return { id };
          }
          default:
            return neverAsAny(service);
        }
      }),

    /**
     * Change a credential in place: reconnect it, replace its key, or edit its
     * fields. It keeps its id and its name, which is what programs connect with.
     */
    change: userProcedure
      .input(z.object({ id: z.string(), entry: EntryInput }))
      .mutation(async ({ input }): Promise<{ id: string }> => {
        const ctx = currentContext();
        const teamId = ctx.user.teamId as TeamId;
        const { row, description } = await usableStoredCredential(teamId, input.id);
        const stored = await storedValues(row, input.id);
        const { ref } = description;
        const credentials =
          ref.kind === 'module'
            ? await reportingRefusals(() =>
                staticRemoteModuleFields({
                  teamId,
                  adapterType: ref.adapterType,
                  declaredCredential: ref.declaredCredential,
                  fields: changedValues(description.fields, stored, moduleFieldsEntry(input.entry)),
                }),
              )
            : await typeCredentials({
                type: row.type,
                description,
                entry: input.entry,
                stored,
                made: async (baseUrl) =>
                  rebasedIntrinsicCredentials(JSON.parse(await decryptToken(row.credentials, input.id)), baseUrl),
              });

        await updateStoredCredential({
          teamId,
          id: input.id,
          name: row.name,
          encrypted: await encryptToken(JSON.stringify(credentials), input.id),
          identifier: credentialIdentifier(row.type, credentials),
          setBy: ctx.user.id as UserId,
          appId: appIdForArrival(row.type, arrivalOf(input.entry)),
        });
        forgetCachedClients(row.type, input.id);
        return { id: input.id };
      }),

    addCredential: userProcedure
      .input(
        z.intersection(
          z.object({
            name: z.string(),
            use: GranteesInput.optional(),
          }),
          z.union([
            z.object({
              type: z.literal(ExternalServiceType.AFFINITY),
              credentials: affinityCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.ATTIO),
              credentials: attioCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.SLACK),
              credentials: slackCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.AIRTABLE),
              credentials: airtableCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.GOOGLE),
              credentials: googleCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.GOOGLE_GMAIL),
              // Either Gmail connect form's posted values: a mailbox address
              // under the delegated method, a pasted refresh token under oauth.
              credentials: z.union([gmailRefreshTokenCredsParser, gmailDelegatedCredsParser]),
            }),
            z.object({
              type: z.literal(ExternalServiceType.DROPBOX),
              credentials: dropboxCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.GRANOLA),
              credentials: granolaCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.EVERTRACE),
              credentials: evertraceCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.DEALROOM),
              credentials: dealroomCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.MCP),
              credentials: mcpCredsParser,
            }),
            // The intrinsic types — we own both ends of the auth. The caller
            // supplies no key; the server mints one with the right scope,
            // registers it for echo suppression, and stores the plaintext
            // alongside the api-key row id so the adapter can replay it and
            // delete can find the row to revoke. `baseUrl` is for a self-hoster
            // pointing at their own deployment; omitted, it resolves to this
            // instance.
            z.object({
              type: z.enum([
                ExternalServiceType.NATIVE_VALUATIONS,
                ExternalServiceType.NATIVE_KNOWLEDGE,
              ]),
              baseUrl: z.string().url().optional(),
            }),
            z.object({
              type: z.nativeEnum(ExternalServiceType),
              claimToken: z.string(),
            }),
          ]),
        ),
      )
      .mutation(async ({ input }) => {
        const ctx = currentContext();
        const use = await useForNewConnection({ teamId: ctx.user.teamId, use: input.use });

        let credentials: unknown;
        if ('claimToken' in input) {
          credentials = await claimPendingCredentials(input.claimToken, ctx.user.id);
        } else if (!('credentials' in input)) {
          // Intrinsic credential — the server mints + registers an Listen-Fire-owned
          // token. WHICH types those are is derived from the provisioner
          // registry rather than listed here, so adding one cannot leave this
          // branch behind (see intrinsic_provision.ts). Shared with the
          // author-time connect-link path so the two can never drift.
          const provisioner = intrinsicProvisionerForType(input.type);
          if (!provisioner) {
            throw new Error(`No intrinsic provisioner is registered for ${input.type}`);
          }
          ({ credentials } = await provisioner.provision({
            teamId: ctx.user.teamId as TeamId,
            userId: ctx.user.id as UserId,
            credentialName: input.name,
            baseUrl: 'baseUrl' in input ? input.baseUrl : undefined,
          }));
        } else {
          credentials = input.credentials;
        }

        if (input.type === ExternalServiceType.GOOGLE_GMAIL) {
          credentials = await gmailCredentialToStore(credentials);
        }

        const appId = appIdForArrival(input.type, 'claimToken' in input ? 'signed-in' : 'entered');
        await persistCredential({
          teamId: ctx.user.teamId as TeamId,
          userId: ctx.user.id as UserId,
          name: input.name,
          type: input.type,
          credentials,
          use,
          ...(appId !== undefined ? { appId } : {}),
        });
      }),

    updateCredential: userProcedure
      .input(
        z.intersection(
          z.object({
            id: z.string(),
            name: z.string(),
          }),
          z.union([
            z.object({
              type: z.literal(ExternalServiceType.AFFINITY),
              credentials: affinityCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.ATTIO),
              credentials: attioCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.SLACK),
              credentials: slackCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.AIRTABLE),
              credentials: airtableCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.GOOGLE),
              credentials: googleCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.GOOGLE_GMAIL),
              // Either Gmail connect form's posted values: a mailbox address
              // under the delegated method, a pasted refresh token under oauth.
              credentials: z.union([gmailRefreshTokenCredsParser, gmailDelegatedCredsParser]),
            }),
            z.object({
              type: z.literal(ExternalServiceType.DROPBOX),
              credentials: dropboxCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.GRANOLA),
              credentials: granolaCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.EVERTRACE),
              credentials: evertraceCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.DEALROOM),
              credentials: dealroomCredsParser,
            }),
            z.object({
              type: z.literal(ExternalServiceType.MCP),
              credentials: mcpCredsParser,
            }),
            // NATIVE_VALUATIONS updates never rotate the api-key (a re-mint
            // is a delete + add). Caller can only edit name + optional
            // baseUrl; we preserve apiKey + apiKeyId from the existing row.
            z.object({
              type: z.literal(ExternalServiceType.NATIVE_VALUATIONS),
              baseUrl: z.string().url().optional(),
            }),
            z.object({
              type: z.nativeEnum(ExternalServiceType),
              claimToken: z.string(),
            }),
          ]),
        ),
      )
      .mutation(async ({ input }) => {
        const ctx = currentContext();
        if (await connectionUnseen(input.id)) throw connectionNotFound(input.id);

        const existing = await getAutomationsQb(['external_service_credentials'])
          .selectFrom('external_service_credentials')
          .where('id', '=', input.id as ExternalServiceCredentialsId)
          .where('team_id', '=', ctx.user.teamId as TeamId)
          .select(['type', 'credentials'])
          .executeTakeFirst();
        if (existing === undefined) throw connectionNotFound(input.id);

        if (existing.type !== input.type) {
          throw new Error('Cannot change credentials type');
        }

        let credentials: unknown;
        if ('claimToken' in input) {
          credentials = await claimPendingCredentials(input.claimToken, ctx.user.id);
        } else if (input.type === ExternalServiceType.NATIVE_VALUATIONS) {
          const decrypted = await decryptToken(existing.credentials as Buffer, input.id);
          const prior = nativeValuationsCredsParser.parse(JSON.parse(decrypted));
          credentials = {
            apiKey: prior.apiKey,
            ...(prior.apiKeyId ? { apiKeyId: prior.apiKeyId } : {}),
            ...(input.baseUrl ? { baseUrl: input.baseUrl } : {}),
          };
        } else {
          credentials = input.credentials;
        }

        if (input.type === ExternalServiceType.GOOGLE_GMAIL) {
          credentials = await gmailCredentialToStore(credentials);
        }

        const encrypted = await encryptToken(JSON.stringify(credentials), input.id);

        await updateStoredCredential({
          teamId: ctx.user.teamId as TeamId,
          id: input.id,
          name: input.name,
          encrypted,
          identifier: credentialIdentifier(input.type, credentials),
          setBy: ctx.user.id as UserId,
          appId: appIdForArrival(input.type, 'claimToken' in input ? 'signed-in' : 'entered'),
        });

        forgetCachedClients(input.type, input.id);
      }),

    deleteCredential: userProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input }) => {
        const ctx = currentContext();
        if (await connectionUnseen(input.id)) throw connectionNotFound(input.id);
        await deleteCredential({
          teamId: ctx.user.teamId as TeamId,
          id: input.id as ExternalServiceCredentialsId,
        });
      }),

    /**
     * How THIS deployment connects each credential type — the same derivation
     * the movement catalog advertises. A type whose OAuth connector has no
     * client-id/secret here falls back to whatever else it can do (Attio: a
     * pasted access token), so the connect UI never offers a sign-in button
     * this server can't run.
     */
    connectMethods: userProcedure.query(() => {
      const methods: Partial<Record<ExternalServiceType, ConnectMethod>> = {};
      for (const type of Object.values(ExternalServiceType)) {
        methods[type] = connectMethodForType(type);
      }
      return methods;
    }),

    slackConnectUrl: userProcedure.mutation(async () => {
      const ctx = currentContext();
      const installUrl = await services.slack?.generateInstallUrl();
      if (installUrl) {
        const state = extractStateFromUrl(installUrl);
        if (state) bindFlowToUser(state, ctx.user.id);
      }
      return installUrl;
    }),

    airtableConnectUrl: userProcedure.mutation(async () => {
      const ctx = currentContext();
      const installUrl = await services.airtable?.generateInstallUrl();
      if (installUrl) {
        const state = extractStateFromUrl(installUrl);
        if (state) bindFlowToUser(state, ctx.user.id);
      }
      return installUrl;
    }),

    attioConnectUrl: userProcedure.mutation(async () => {
      const ctx = currentContext();
      const installUrl = await services.attio?.generateInstallUrl();
      if (installUrl) {
        const state = extractStateFromUrl(installUrl);
        if (state) bindFlowToUser(state, ctx.user.id);
      }
      return installUrl;
    }),

    googleConnectUrl: userProcedure.mutation(async () => {
      const ctx = currentContext();
      const installUrl = await services.google?.generateInstallUrl();
      if (installUrl) {
        const state = extractStateFromUrl(installUrl);
        if (state) bindFlowToUser(state, ctx.user.id);
      }
      return installUrl;
    }),

    /**
     * How THIS deployment connects a Gmail mailbox. `connectMethods` above
     * cannot answer it: under the sign-in method a deployment with no OAuth
     * client still offers a key-entry form, and so does the delegated method —
     * but one asks for a refresh token and the other for a mailbox address, and
     * the UI must not show the wrong one.
     */
    gmailConnectPolicy: userProcedure.query(() => ({
      method: gmailConnectMethod(),
      signIn: Boolean(services.gmail),
    })),

    // Only answers on a deployment that connects Gmail by sign-in; under the
    // delegated method `services.gmail` is unregistered and this returns
    // undefined.
    gmailConnectUrl: userProcedure.mutation(async () => {
      const ctx = currentContext();
      const installUrl = await services.gmail?.generateInstallUrl();
      if (installUrl) {
        const state = extractStateFromUrl(installUrl);
        if (state) bindFlowToUser(state, ctx.user.id);
      }
      return installUrl;
    }),

    dropboxConnectUrl: userProcedure.mutation(async () => {
      const ctx = currentContext();
      const installUrl = services.dropbox?.generateInstallUrl();
      if (installUrl) {
        const state = extractStateFromUrl(installUrl);
        if (state) bindFlowToUser(state, ctx.user.id);
      }
      return installUrl;
    }),

    attioListObjects: userProcedure
      .input(
        z.object({
          credentialsId: z.string().nullish(),
        }),
      )
      .query(async ({ input }) => {
        if (!input.credentialsId) {
          return [];
        }
        if (await connectionUnseen(input.credentialsId)) throw connectionNotFound(input.credentialsId);

        const credentials = await getAutomationsQb(['external_service_credentials'])
          .selectFrom('external_service_credentials')
          .select(['id', 'credentials'])
          .where('id', '=', input.credentialsId as ExternalServiceCredentialsId)
          .executeTakeFirstOrThrow();

        const decrypted = await decryptToken(credentials.credentials, input.credentialsId);
        const creds = maybeFakeCreds(attioCredsParser.parse(JSON.parse(decrypted)), 'ATTIO');

        // Introspection reads the credential directly: an Attio access token
        // authenticates the same whether OAuth minted it or the user pasted
        // it, so this must not depend on the OAuth connector being wired.
        return getAttioClient(creds.accessToken, creds.baseUrl).listObjects();
      }),

    /**
     * Lightweight adapter introspection. Returns:
     *   - `entries` — the catalog of entry-point types (writable record
     *     types + author-time meta-types). One or two API calls,
     *     no per-type attribute fan-out.
     *   - `runtimeCapabilities` — whole-adapter capability (incoming-edge
     *     traversal, edge properties, resources) that gates editor UI.
     *   - `supportedTriggers` — trigger kinds the adapter can fire,
     *     drives the input-trigger kind picker.
     *
     * All three are adapter-level (not per-type), so they ride together
     * in one round-trip. The surviving input editor consumes ADAPTER refs
     * only.
     */
    listEntryPoints: userProcedure
      .input(
        z.object({
          ref: schemaRefSchema,
          credentialsId: z.string().optional(),
        }),
      )
      .query(async ({ input }) => {
        const ctx = currentContext();
        const adapterType = adapterTypeForRef(input.ref);
        if (!adapterType || !hasAdapter(adapterType)) {
          return { entries: [], runtimeCapabilities: null, supportedTriggers: [] };
        }
        const credentialsId = input.credentialsId ?? credentialsIdFromRef(input.ref) ?? undefined;
        if (credentialsId !== undefined && (await connectionUnseen(credentialsId))) throw connectionNotFound(credentialsId);
        const adapter = await resolveAdapter({
          adapterType,
          teamId: ctx.user.teamId as TeamId,
          credentialsId,
        });
        return {
          entries: await adapter.listEntryPoints(),
          runtimeCapabilities: adapter.runtimeCapabilities(),
          supportedTriggers: adapter.supportedTriggers,
        };
      }),

    /**
     * Batched on-demand fetcher for type descriptors — the input editor's
     * primary schema-introspection primitive. Pass every typeId the editor
     * needs and get back a map of full descriptors in one round-trip. The
     * adapter's `describe(typeId)` is the source of truth; per-type
     * attribute fetches are lazy + cached inside the adapter.
     */
    describeTypes: userProcedure
      .input(
        z.object({
          ref: schemaRefSchema,
          credentialsId: z.string().optional(),
          typeIds: z.array(z.string()),
        }),
      )
      .query(async ({ input }) => {
        const ctx = currentContext();
        const adapterType = adapterTypeForRef(input.ref);
        if (!adapterType || !hasAdapter(adapterType) || input.typeIds.length === 0)
          return {};
        const credentialsId = input.credentialsId ?? credentialsIdFromRef(input.ref) ?? undefined;
        if (credentialsId !== undefined && (await connectionUnseen(credentialsId))) throw connectionNotFound(credentialsId);
        const adapter = await resolveAdapter({
          adapterType,
          teamId: ctx.user.teamId as TeamId,
          credentialsId,
        });
        const out: Record<string, SchemaTypeDescriptor> = {};
        await Promise.all(
          input.typeIds.map(async (typeId) => {
            const t = await adapter.describe(typeId);
            if (t) out[typeId] = t;
          }),
        );
        return out;
      }),
  });
};

decidesEach('credentials', {
  getCredentials: USE_CONNECTION,
  list: USE_CONNECTION,
  detail: USE_CONNECTION,
  // Names a channel, not a thing; the automations it lists are only those the caller may read.
  builtInDetail: { exempt: "a channel of the deployment itself, no connection or named automation" },
  services: EXEMPT.deploymentConnects,
  // A reconnect names the credential it replaces and asks to use it; starting
  // a new one names none, and its use list is decided as `create`'s is.
  startSignIn: USE_CONNECTION,
  create: EXEMPT.newConnection,
  change: USE_CONNECTION,
  addCredential: EXEMPT.newConnection,
  updateCredential: USE_CONNECTION,
  deleteCredential: USE_CONNECTION,
  connectMethods: EXEMPT.deploymentConnects,
  slackConnectUrl: EXEMPT.newConnection,
  airtableConnectUrl: EXEMPT.newConnection,
  attioConnectUrl: EXEMPT.newConnection,
  googleConnectUrl: EXEMPT.newConnection,
  gmailConnectPolicy: EXEMPT.deploymentConnects,
  gmailConnectUrl: EXEMPT.newConnection,
  dropboxConnectUrl: EXEMPT.newConnection,
  attioListObjects: USE_CONNECTION,
  listEntryPoints: USE_CONNECTION,
  describeTypes: USE_CONNECTION,
});

export { credentialsRouter };
