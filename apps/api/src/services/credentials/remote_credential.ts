// Minting the credential for a remote (homespun-CRM) adapter.
//
// A remote adapter authenticates each RPC with a single secret (bearer token or
// shared-secret header — see `protocol/client.ts` `authHeader`). That secret
// lives, encrypted, in a `REMOTE`-type `external_service_credentials` row whose
// `app_id` is the adapter's slug. The `app_id` binding is the safety property:
// `resolveAdapter` refuses a credential whose `app_id` does not match the
// install's `adapter_type`, so a secret minted for one remote adapter can never
// drive another.
//
// Both provisioning surfaces — the one-step web install and the connect-link
// key-entry submit — mint through here, so the type + app_id + payload shape are
// declared in exactly one place.

import type { TeamId } from '../../generated/kysely/core/Team';
import type { UserId } from '../../generated/kysely/core/User';
import type { Grantee } from '../access/statement';

import { persistCredential, updateStoredCredential } from './persist_credential';
import { encryptToken } from '../../lib/credentials';
import { getAutomationsQb } from '../../lib/kysely';
import ExternalServiceType from '../../generated/kysely/automations/ExternalServiceType';
import { ExternalServiceCredentialsId } from '../../generated/kysely/automations/ExternalServiceCredentials';
import { RemoteAdapterCredentialPayload } from '../translation_graph/adapters/remote/manifest';

export interface MintRemoteCredentialInput {
  teamId: TeamId;
  /** The member provisioning the secret; null for system/harness flows (the
   *  column is nullable). */
  userId?: UserId | null;
  /** The remote adapter's slug — becomes the credential's `app_id`, binding the
   *  secret to this adapter. */
  adapterType: string;
  /** Credential row name (unique per team); the adapter's display name. */
  displayName: string;
  /** The raw auth secret the remote server checks on every request. Stored only
   *  inside the encrypted `{ secret }` payload — never in the manifest. */
  secret: string;
  /** Re-provision (rotate) an existing same-name credential instead of erroring. */
  replaceExisting?: boolean;
  /** Who may use it (`persistCredential`'s `use`). */
  use: readonly Grantee[];
  /** The host's OAuth app at the provider, per declared `oauth2` credential.
   *  Kept with the install's secret; the host refreshes with it. */
  oauthClients?: RemoteAdapterCredentialPayload['oauthClients'];
}

/**
 * Mint (or rotate) the `REMOTE` credential for a remote adapter and return its
 * id. The caller writes that id onto the `remote_adapter` row's `credentials_id`.
 */
export async function mintRemoteCredential(
  input: MintRemoteCredentialInput,
): Promise<{ credentialsId: string }> {
  const payload: RemoteAdapterCredentialPayload = {
    secret: input.secret,
    ...(input.oauthClients !== undefined ? { oauthClients: input.oauthClients } : {}),
  };
  const credentialsId = await persistCredential({
    teamId: input.teamId,
    userId: input.userId ?? null,
    type: ExternalServiceType.REMOTE,
    name: input.displayName,
    appId: input.adapterType,
    credentials: payload,
    use: input.use,
    replaceExisting: input.replaceExisting ?? false,
  });
  return { credentialsId };
}

export interface MintRemoteModuleCredentialInput {
  teamId: TeamId;
  userId?: UserId | null;
  /** The module's slug: the credential belongs to it alone (`app_id`). */
  adapterType: string;
  /** The credential it fills among those the module's manifest declares. */
  declaredCredential: string;
  /** The name a movement imports it by (`import { alice_hubspot } from credentials`). */
  name: string;
  /** The declared credential's fields (an OAuth one's `access_token`,
   *  `refresh_token`, `expires_at`). Stored flat, as the secrets store reads
   *  and writes them. */
  fields: Record<string, string>;
  replaceExisting?: boolean;
  /** Who may use it (`persistCredential`'s `use`). */
  use: readonly Grantee[];
}

/**
 * Mint one user's PROVIDER credential for a remote module — what a
 * connection names with `using` (`connect hs_alice using alice_hubspot`).
 * Distinct from the install's server secret: that one signs every call; this
 * one is carried in each call as the request's `credential`, refreshed by the
 * host, and a rotated token is written back to this row.
 */
export async function mintRemoteModuleCredential(
  input: MintRemoteModuleCredentialInput,
): Promise<{ credentialsId: string }> {
  const credentialsId = await persistCredential({
    teamId: input.teamId,
    userId: input.userId ?? null,
    type: ExternalServiceType.REMOTE,
    name: input.name,
    appId: input.adapterType,
    declaredCredential: input.declaredCredential,
    credentials: input.fields,
    use: input.use,
    replaceExisting: input.replaceExisting ?? false,
  });
  return { credentialsId };
}

/**
 * Rewrite one user's provider credential for a remote module in place, as a
 * reconnect does: the same row, so its id, name and use list stay, with new
 * fields set by `setBy`. Answers undefined when the row is gone, or no longer
 * this module's credential for this declaration (deleted while its member was
 * signing in).
 */
export async function rewriteRemoteModuleCredential(input: {
  teamId: TeamId;
  credentialsId: string;
  adapterType: string;
  declaredCredential: string;
  fields: Record<string, string>;
  setBy: UserId | null;
}): Promise<{ name: string } | undefined> {
  const row = await getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('id', '=', input.credentialsId as ExternalServiceCredentialsId)
    .where('team_id', '=', input.teamId)
    .where('type', '=', ExternalServiceType.REMOTE)
    .where('app_id', '=', input.adapterType)
    .where('declared_credential', '=', input.declaredCredential)
    .select(['name'])
    .executeTakeFirst();
  if (row === undefined) return undefined;
  await updateStoredCredential({
    teamId: input.teamId,
    id: input.credentialsId,
    name: row.name,
    encrypted: await encryptToken(JSON.stringify(input.fields), input.credentialsId),
    identifier: null,
    setBy: input.setBy,
  });
  return { name: row.name };
}
