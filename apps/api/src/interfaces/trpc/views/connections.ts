/** tRPC surface for one connection's own reads and the Telegram team connection. */

import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import type { UserId } from '../../../generated/kysely/core/User';
import type { TeamId } from '../../../generated/kysely/core/Team';
import type { ExternalServiceCredentialsId } from '../../../generated/kysely/automations/ExternalServiceCredentials';

import { currentContext } from '../../../services/context';
import { trpc } from '../trpc';
import { getAutomationsQb } from '../../../lib/kysely';
import { userProcedure as sharedUserProcedure } from '../procedures';
import ExternalServiceType from '../../../generated/kysely/automations/ExternalServiceType';
import { movementsImportingCredential } from '../../../services/connections/credential_dependents';
import { teamAdapterManifests } from '../../../services/translation_graph/adapters/team_manifests';
import { loadCredentialRows } from '../../../services/translation_graph/movement/catalog';
import { callerAudience } from '../../../services/translation_graph/movement/audience';
import { credentialImportNames } from 'movement-engine/public/catalog';
import {
  builtInBotUsername,
  ensureSharedTelegramTeamCredential,
  mintTelegramToken,
  telegramStartUrl,
} from '../../../services/translation_graph/adapters/telegram/handshake';
import { USE_CONNECTION, connectionUnseen, decidesEach, readableAmong } from '../../access_route';
import { recentDeliveriesOf, type ConnectionDelivery } from '../../../services/inbound/connection_deliveries';
import { GranteesInput } from '../../../services/access/stated_input';
import { useForNewConnection } from './connection_creation';


/**
 * Everything that would be affected by deleting one credential — the
 * payload behind the delete-confirmation dialog. Enumerated honestly
 * from the schema and the movement TEXT:
 *
 *   - `movements` — saved movement files whose source imports one of the
 *     credential's import names (`import { <name> } from credentials`).
 *     No FK exists (the TEXT is canonical); re-derived by scanning each
 *     team source, the same posture as movement file dependents. These
 *     break loud: their next check/save/run fails on the unresolved
 *     import.
 *   - `automations` — `automations.trigger` rows with
 *     `credentials_id = <this credential>`. The delete releases them
 *     (the vault's in-schema ON DELETE SET NULL), so the trigger row
 *     survives but stops matching inbound events — silent at the database
 *     layer, which is exactly why the dialog lists them by name before
 *     the user confirms.
 *   - `webhookSubscriptionCount` — `automations.webhook_subscription` rows
 *     (ON DELETE CASCADE: they go away with the credential). The
 *     source-side registration is deregistered best-effort on delete.
 *   - `remoteAdapterCount` — the remaining `credentials_id` FK in the
 *     schema (`remote_adapter`), ON DELETE SET NULL. Surfaced as a count
 *     so the dialog never hides a reference.
 */
export type CredentialDependentsPayload = {
  importNames: string[];
  movements: { id: string; name: string; validityStatus: string | null }[];
  automations: { id: string; name: string }[];
  webhookSubscriptionCount: number;
  remoteAdapterCount: number;
};

/**
 * What connecting the team to Telegram answers: the connection, or why it was
 * refused. A refusal is a result with a reason of its own, so the page tells
 * them apart by the reason and never by text written for agents.
 *   - `needs_use`: the team has no Telegram connection and no statement of who
 *     may use the one this would create.
 *   - `not_usable`: the connection exists and the caller may not use it.
 *   - `given_for_existing`: a use list was given for a connection that exists,
 *     where it would not be applied.
 */
type TelegramTeamConnect =
  | { ok: true; id: string; name: string; created: boolean }
  | { ok: false; reason: 'needs_use' | 'not_usable' | 'given_for_existing' };

const connectionsRouter = (procedure: typeof trpc.procedure) => {
  const userProcedure = sharedUserProcedure(procedure);

  return trpc.router({
    /**
     * The connection's recent deliveries, so an event that set nothing off can
     * be found and asked "why didn't this fire?". A connection the caller may
     * not use answers as one that does not exist.
     */
    deliveries: userProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input }): Promise<ConnectionDelivery[]> => {
        const teamId = currentContext().user.teamId as TeamId;
        const owned = await getAutomationsQb(['external_service_credentials'])
          .selectFrom('external_service_credentials')
          .where((eb) => eb(eb.cast<string>('id', 'text'), '=', input.id))
          .where('team_id', '=', teamId)
          .select(['id'])
          .executeTakeFirst();
        if (owned === undefined || (await connectionUnseen(input.id))) {
          throw new TRPCError({ code: 'NOT_FOUND', message: `No connection ${input.id}.` });
        }
        return recentDeliveriesOf({ teamId, connectionId: owned.id });
      }),

    /**
     * What deleting this credential would affect — the read-only payload
     * behind the delete-confirmation dialog (see
     * `CredentialDependentsPayload` for the honest enumeration). The
     * deletion itself stays on `pipelineConfiguration.deleteCredential`,
     * which owns the per-type teardown (token revocation, cached-client
     * eviction, owned-token release, webhook deregistration).
     */
    credentialDependents: userProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input }): Promise<CredentialDependentsPayload> => {
        const ctx = currentContext();
        const teamId = ctx.user.teamId as TeamId;
        const credentialId = input.id as ExternalServiceCredentialsId;

        // Ownership gate: the id must be one of this team's credentials, and
        // one the caller may use. Everything below filters by credentials_id
        // alone, which is safe only once we know both.
        const owned = await getAutomationsQb(['external_service_credentials'])
          .selectFrom('external_service_credentials')
          .where('id', '=', credentialId)
          .where('team_id', '=', teamId)
          .select(['id'])
          .executeTakeFirst();
        if (owned === undefined || (await connectionUnseen(input.id))) {
          throw new TRPCError({ code: 'NOT_FOUND', message: `No connection ${input.id}.` });
        }

        const [
          credentialRows,
          manifests,
          movementRows,
          triggerRows,
          webhookRows,
          remoteAdapterRows,
        ] = await Promise.all([
          loadCredentialRows(teamId, callerAudience()),
          teamAdapterManifests(teamId, []),
          getAutomationsQb(['movement'])
            .selectFrom('movement')
            .where('team_id', '=', teamId)
            .select(['id', 'name', 'validity_status', 'source'])
            .execute(),
          getAutomationsQb(['trigger'])
            .selectFrom('trigger')
            .where('team_id', '=', teamId)
            .where('credentials_id', '=', credentialId)
            .select(['id', 'name', 'movement_id'])
            .orderBy('name', 'asc')
            .execute(),
          getAutomationsQb(['webhook_subscription'])
            .selectFrom('webhook_subscription')
            .where('credentials_id', '=', credentialId)
            .where('deleted_at', 'is', null)
            .select(['id'])
            .execute(),
          getAutomationsQb(['remote_adapter'])
            .selectFrom('remote_adapter')
            .where('credentials_id', '=', credentialId)
            .select(['id'])
            .execute(),
        ]);

        // The credential's import names, computed over ALL team rows —
        // collision suffixes depend on the whole set, so projecting a
        // single row in isolation could disagree with what the language
        // actually resolves.
        const byImportName = credentialImportNames({
          rows: credentialRows,
          manifests,
        });
        const importNames = Object.entries(byImportName)
          .filter(([, row]) => row.id === (credentialId as unknown as string))
          .map(([name]) => name);

        // Only what the caller may read is counted or named.
        const readableMovements = await readableAmong(movementRows, { automationOf: (m) => m.id, teamIds: [teamId] });
        const readableTriggers = await readableAmong(triggerRows, { automationOf: (t) => t.movement_id, teamIds: [teamId] });
        const movements = movementsImportingCredential(
          readableMovements.map((m) => ({
            id: m.id as unknown as string,
            name: m.name,
            validityStatus: m.validity_status,
            source: m.source,
          })),
          importNames,
        );

        return {
          importNames,
          movements,
          automations: readableTriggers.map((t) => ({
            id: t.id as unknown as string,
            name: t.name,
          })),
          webhookSubscriptionCount: webhookRows.length,
          remoteAdapterCount: remoteAdapterRows.length,
        };
      }),

    /**
     * Mint a one-time deep-link handshake token for the logged-in user and
     * return the `t.me/<bot>?start=<token>` URL they open to bind their
     * Telegram account. The token carries the (user, team) identity; the
     * actual `telegram_identity` binding is written only when the user's real
     * Telegram account sends `/start <token>` (Chunk 5's webhook →
     * `bindTelegramFromStart`) — so the URL is safe to display.
     *
     * Requires `TELEGRAM_BOT_USERNAME` (the shared bot's @username) to build
     * the link; unset → a clear "bot not configured" error rather than a
     * broken URL. Dedupe lives in `mintTelegramToken` (one live unconsumed
     * token per user/team).
     *
     */
    connectTelegram: userProcedure.mutation(
      async (): Promise<{ url: string; token: string; expiresAt: Date }> => {
        const botUsername = builtInBotUsername();
        if (!botUsername) {
          throw new Error(
            'Telegram bot is not configured. Set TELEGRAM_BOT_USERNAME to enable account linking.',
          );
        }

        const ctx = currentContext();
        const { token, expiresAt } = await mintTelegramToken({
          nativeUserId: ctx.user.id,
          teamId: ctx.user.teamId,
        });

        return { url: telegramStartUrl({ botUsername, token }), token, expiresAt };
      },
    ),

    /**
     * Connect the TEAM to the optional shared built-in Telegram bot (the empty
     * `TELEGRAM` credential). Distinct from `connectTelegram`, which links a
     * single USER's identity via the deep-link handshake. Mechanics live in
     * `ensureSharedTelegramTeamCredential` (shared with the author-time
     * connect-link landing route).
     */
    connectTelegramTeam: userProcedure
      .input(z.object({ use: GranteesInput.optional() }).optional())
      .mutation(async ({ input }): Promise<TelegramTeamConnect> => {
        const ctx = currentContext();
        const teamId = ctx.user.teamId as TeamId;
        const existing = await getAutomationsQb(['external_service_credentials'])
          .selectFrom('external_service_credentials')
          .where('team_id', '=', teamId)
          .where('type', '=', ExternalServiceType.TELEGRAM)
          .select('id')
          .executeTakeFirst();
        // Who may use it is asked only of a connection this creates; one given
        // for the team's existing connection would not be applied, so it is refused.
        if (existing !== undefined && input?.use !== undefined) return { ok: false, reason: 'given_for_existing' };
        if (existing === undefined && input?.use === undefined) return { ok: false, reason: 'needs_use' };
        const use = existing === undefined ? await useForNewConnection({ teamId, use: input?.use }) : undefined;
        const ensured = await ensureSharedTelegramTeamCredential({
          teamId,
          userId: ctx.user.id as UserId,
          use,
        });
        if ('needsUse' in ensured) return { ok: false, reason: 'needs_use' };
        // A team holds one shared Telegram connection: one the caller may not
        // use is not handed to them, and no second is made beside it.
        if (!ensured.created && (await connectionUnseen(ensured.id))) return { ok: false, reason: 'not_usable' };
        return { ok: true, ...ensured };
      }),
  });
};

decidesEach('connections', {
  credentialDependents: USE_CONNECTION,
  deliveries: USE_CONNECTION,
  connectTelegram: { exempt: "links the caller's own Telegram account, no connection" },
  connectTelegramTeam: USE_CONNECTION,
});

export { connectionsRouter };
