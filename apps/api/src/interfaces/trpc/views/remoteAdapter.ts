import { TRPCError } from '@trpc/server';
import { z } from 'zod';

import type { TeamId } from '../../../generated/kysely/core/Team';
import type { UserId } from '../../../generated/kysely/core/User';

import { GranteesInput } from '../../../services/access/stated_input';
import { currentContext } from '../../../services/context';
import {
  ModuleRefused,
  installModuleByAddress,
  previewModule,
  previewRefresh,
  previewRemoval,
  refreshModule,
  removeModule,
} from '../../../services/translation_graph/adapters/remote/by_address';
import { RemoteAdapterManifestFile } from '../../../services/translation_graph/adapters/remote/manifest';
import { getRemoteAdapter } from '../../../services/translation_graph/adapters/remote/store';
import { callerAudience } from '../../../services/translation_graph/movement/audience';
import { EXEMPT, decidesEach } from '../../access_route';
import { teamAdminProcedure as sharedTeamAdminProcedure } from '../procedures';
import { trpc } from '../trpc';
import { useForNewConnection } from './connection_creation';

/**
 * tRPC router for a team's own modules: adding one by its address, refreshing
 * it, removing it. Every procedure is for the team's admins. The team always
 * comes from the authed context, so a call only ever touches the caller's own
 * team, and a server's secret never comes back out.
 *
 * The previews are mutations, not queries: each asks a server over the
 * network (and one carries a secret), so none may be re-run by a cache.
 */

const ServerInput = z.object({
  baseUrl: z.string().trim().min(1),
  secret: z.string().min(1),
  authStrategy: RemoteAdapterManifestFile.shape.authStrategy,
});

/** A server and the name its secret's connection takes; the module's slug when none is given. */
const NamedServerInput = ServerInput.extend({ displayName: z.string().trim().min(1).optional() });

const SlugInput = z.object({ slug: z.string().min(1) });

/** A refusal of an install or refresh, as the caller reads it. */
async function reportingRefusals<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ModuleRefused) throw new TRPCError({ code: 'BAD_REQUEST', message: error.message });
    throw error;
  }
}

async function requireHeld(teamId: TeamId, slug: string): Promise<void> {
  if ((await getRemoteAdapter({ teamId, adapterType: slug })) === null) {
    throw new TRPCError({ code: 'NOT_FOUND', message: `Your team has no module called "${slug}".` });
  }
}

const remoteAdapterRouter = (procedure: typeof trpc.procedure) => {
  const adminProcedure = sharedTeamAdminProcedure(procedure);
  const teamOfCall = () => currentContext().user.teamId as TeamId;

  return trpc.router({
    /** What the server at an address offers, and what would stop it being installed under the name given. Stores nothing. */
    preview: adminProcedure.input(NamedServerInput).mutation(({ input }) => {
      const { displayName, ...server } = input;
      return previewModule({ teamId: teamOfCall(), server, ...(displayName !== undefined ? { displayName } : {}) });
    }),

    /** Add the module at an address; its secret becomes a connection the `use` list may use. */
    install: adminProcedure
      .input(NamedServerInput.extend({ use: GranteesInput.optional() }))
      .mutation(async ({ input }) => {
        const teamId = teamOfCall();
        const { use: given, displayName, ...server } = input;
        const use = await useForNewConnection({ teamId, use: given });
        return reportingRefusals(() =>
          installModuleByAddress({
            teamId,
            userId: currentContext().user.id as UserId,
            server,
            ...(displayName !== undefined ? { displayName } : {}),
            use,
          }),
        );
      }),

    /** What the module's server offers now, and which saved automations a refresh would break. */
    previewRefresh: adminProcedure.input(SlugInput).mutation(async ({ input }) => {
      const teamId = teamOfCall();
      await requireHeld(teamId, input.slug);
      return previewRefresh({ teamId, slug: input.slug, audience: callerAudience() });
    }),

    refresh: adminProcedure.input(SlugInput).mutation(async ({ input }) => {
      const teamId = teamOfCall();
      await requireHeld(teamId, input.slug);
      await reportingRefusals(() => refreshModule({ teamId, slug: input.slug }));
      return { slug: input.slug };
    }),

    /** Which saved automations removing the module would break. */
    previewRemoval: adminProcedure.input(SlugInput).mutation(async ({ input }) => {
      const teamId = teamOfCall();
      await requireHeld(teamId, input.slug);
      return (await previewRemoval({ teamId, slug: input.slug, audience: callerAudience() })).dependents;
    }),

    remove: adminProcedure.input(SlugInput).mutation(async ({ input }) => {
      const teamId = teamOfCall();
      await requireHeld(teamId, input.slug);
      await removeModule({ teamId, slug: input.slug });
      return { slug: input.slug };
    }),
  });
};

decidesEach('remoteAdapter', {
  preview: { exempt: "reads a server's manifest for a team admin and stores nothing" },
  install: EXEMPT.newConnection,
  previewRefresh: { exempt: 'a team admin refreshes a module of the team catalog; its secret is used, never shown' },
  refresh: { exempt: 'a team admin refreshes a module of the team catalog; its secret is used, never shown' },
  previewRemoval: { exempt: 'uninstalls a module of the team catalog; its connections stay' },
  remove: { exempt: 'uninstalls a module of the team catalog; its connections stay' },
});

export { remoteAdapterRouter };
