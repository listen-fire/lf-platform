// The team's step-values setting on its settings page, against a REAL DB: any
// member reads it; only a team admin changes it, and only on their own team.

import { randomUUID } from 'node:crypto';

import type { TeamId } from '../../../../generated/kysely/core/Team';

import { getAutomationsQb } from '../../../../lib/kysely';
import { Context } from '../../../../services/context';
import { userPrincipal } from '../../../../services/principal';
import { readStepValues } from '../../../../services/step_values/setting';
import { trpc } from '../../trpc';
import { stepValuesRouter } from '../stepValues';

type Actor = { userId: string; teamId: TeamId; access: 'read' | 'write' | 'admin' };

function callerFor() {
  return stepValuesRouter(trpc.procedure).createCaller({ authorise: async () => {} });
}

/** The call's outcome, settled INSIDE the context: a Context that ends in an
 *  error re-emits it as an unhandled 'error' event, hiding the tRPC code. */
function actingAs<T>(actor: Actor, fn: (caller: ReturnType<typeof callerFor>) => Promise<T>): Promise<{ ok: T } | { error: unknown }> {
  const ctx = new Context();
  ctx.bindPrincipal(userPrincipal(actor));
  return ctx.runAsync(() =>
    fn(callerFor()).then(
      (ok) => ({ ok }),
      (error: unknown) => ({ error }),
    ),
  );
}

let teamId: TeamId;
let otherTeamId: TeamId;
let admin: Actor;
let writer: Actor;
let outsider: Actor;

beforeEach(() => {
  teamId = randomUUID() as TeamId;
  otherTeamId = randomUUID() as TeamId;
  admin = { userId: randomUUID(), teamId, access: 'admin' };
  writer = { userId: randomUUID(), teamId, access: 'write' };
  outsider = { userId: randomUUID(), teamId: otherTeamId, access: 'admin' };
});

afterEach(async () => {
  await getAutomationsQb(['team_step_values'])
    .deleteFrom('team_step_values')
    .where('team_id', 'in', [teamId, otherTeamId])
    .execute();
});

describe("the team's step-values setting", () => {
  it('reads off, with 30 days, until an admin changes it', async () => {
    expect(await actingAs(writer, (c) => c.get())).toEqual({
      ok: { keep: false, days: 30, changedAt: null, changedBy: null },
    });
  });

  it('an admin turns values on for 90 days and reads it back', async () => {
    expect(await actingAs(admin, (c) => c.set({ keep: true, days: 90 }))).toEqual({ ok: { keep: true, days: 90 } });
    expect(await actingAs(writer, (c) => c.get())).toEqual({
      ok: { keep: true, days: 90, changedAt: expect.any(String), changedBy: admin.userId },
    });
  });

  it('a member with write access is refused, and the setting does not move', async () => {
    const refused = await actingAs(writer, (c) => c.set({ keep: true, days: 7 }));
    expect(refused).toEqual({
      error: expect.objectContaining({
        code: 'FORBIDDEN',
        message: 'Only a team admin can change whether runs keep step values.',
      }),
    });
    expect((await readStepValues(teamId)).keep).toBe(false);
  });

  it("a change acts on the admin's own team only", async () => {
    await actingAs(outsider, (c) => c.set({ keep: true, days: 7 }));
    expect(await readStepValues(otherTeamId)).toMatchObject({ keep: true, days: 7 });
    expect(await readStepValues(teamId)).toMatchObject({ keep: false, days: 30 });
  });

  it('a period other than 7, 30 or 90 days is refused before anything is written', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the wire can carry any number
    const refused = await actingAs(admin, (c) => c.set({ keep: true, days: 14 as any }));
    expect(refused).toEqual({ error: expect.objectContaining({ code: 'BAD_REQUEST' }) });
    expect((await readStepValues(teamId)).keep).toBe(false);
  });
});
