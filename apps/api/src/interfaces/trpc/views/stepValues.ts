// The team's step-values setting on its settings page: whether runs keep what
// each step saw, and for how long. Any member may read it; changing it takes
// admin access on the team, as switching the team's engine does.

import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { currentPrincipal, meets } from 'principal';
import { isStepValueDays } from 'platform-constants/step_values';

import { readStepValues, writeStepValues } from '../../../services/step_values/setting';
import { trpc } from '../trpc';
import { userProcedure as sharedUserProcedure } from '../procedures';
import { decidesEach } from '../../access_route';

const daysInput = z.number().refine(isStepValueDays, 'A period of 7, 30 or 90 days.');

const stepValuesRouter = (procedure: typeof trpc.procedure) => {
  const userProcedure = sharedUserProcedure(procedure);

  return trpc.router({
    get: userProcedure.query(async () => {
      const setting = await readStepValues(currentPrincipal().teamId);
      return {
        keep: setting.keep,
        days: setting.days,
        changedAt: setting.changedAt?.toISOString() ?? null,
        changedBy: setting.changedBy,
      };
    }),

    set: userProcedure.input(z.object({ keep: z.boolean(), days: daysInput })).mutation(async ({ input }) => {
      const principal = currentPrincipal();
      if (!meets(principal.access, 'admin')) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only a team admin can change whether runs keep step values.',
        });
      }
      await writeStepValues(principal.teamId, { keep: input.keep, days: input.days, changedBy: principal.userId ?? null });
      return { keep: input.keep, days: input.days };
    }),
  });
};

decidesEach('stepValues', {
  get: { exempt: 'a team setting, no automation' },
  set: { exempt: 'a team setting, no automation; changing it needs team admin' },
});

export { stepValuesRouter };
