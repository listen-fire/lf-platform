// "Used by" against a real database: an automation is saved the way a person
// saves it, and the access layer's answer about who may read it is stated here.

import { randomUUID } from 'node:crypto';

import type { TeamId } from '../../../generated/kysely/core/Team';
import type { UserId } from '../../../generated/kysely/core/User';
import { getAutomationsQb, getCoreQb } from '../../../lib/kysely';
import { Context } from '../../context';
import { userPrincipal } from '../../principal';
import { ProvisioningService } from '../../provisioning';
import { cleanupTeam } from '../../../test/harness/cleanup';
import { trpc } from '../../../interfaces/trpc/trpc';

jest.mock('../../credentials/credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));

const readable = new Set<string>();
jest.mock('../../access/decide', () => ({
  ...jest.requireActual('../../access/decide'),
  readableIds: async () => readable,
}));

import { adaptersRouter } from '../../../interfaces/trpc/views/adapters';
import { saveMovement } from '../../translation_graph/movement/provision';
import { automationsUsing } from '../used_by';

const CRON_LISTENER = `
function \`Weekly Digest\`(t: <cron-[:Ticks]->>) {
  fail("nothing to send")
}

listen to cron-[t:Ticks WHERE t.Schedule == "0 9 * * 1"]-> fire \`Weekly Digest\`
`;

let teamId: TeamId;
let userId: UserId;
let movementId: string;

const cron = { kind: 'adapter' as const, adapterType: 'cron' };
const memberPrincipal = () => userPrincipal({ userId, teamId, access: 'write' });

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    .values({ id: teamId, name: `used-by-${teamId.slice(0, 8)}` })
    .execute();
  ({ userId } = await ProvisioningService.provisionUser({ teamId, email: `used-by-${randomUUID().slice(0, 8)}@example.com`, access: 'write' }));
  const saved = await saveMovement({ audience: { for: 'run' }, teamId, source: CRON_LISTENER, name: 'Weekly digest' });
  if (!saved.ok || saved.movementId === undefined) throw new Error(`the automation saves: ${JSON.stringify(saved)}`);
  movementId = saved.movementId;
});

beforeEach(() => {
  readable.clear();
});

afterAll(async () => {
  await cleanupTeam(teamId);
});

describe('the automations an adapter page lists', () => {
  it('lists a saved automation that listens to Schedule, once', async () => {
    readable.add(movementId);
    expect(await automationsUsing({ teamId, target: cron, audience: { for: memberPrincipal() } })).toEqual([{ id: movementId, name: 'Weekly digest' }]);
  });

  it('leaves out an automation the caller may not read', async () => {
    expect(await automationsUsing({ teamId, target: cron, audience: { for: memberPrincipal() } })).toEqual([]);
  });

  it('drops a listen with no automation', async () => {
    readable.add(movementId);
    await getAutomationsQb(['trigger'])
      .insertInto('trigger')
      .values({ id: randomUUID() as never, team_id: teamId, name: 'orphan', kind: 'cron', config: JSON.stringify({}), movement_id: null })
      .execute();
    expect(await automationsUsing({ teamId, target: cron, audience: { for: memberPrincipal() } })).toEqual([{ id: movementId, name: 'Weekly digest' }]);
  });

  it('fills Used by on the adapter detail', async () => {
    readable.add(movementId);
    const ctx = new Context();
    ctx.bindPrincipal(memberPrincipal());
    const detail = await ctx.runAsync(() => adaptersRouter(trpc.procedure).createCaller({ authorise: async () => {} }).get({ slug: 'cron' }));
    expect(detail?.usedBy).toEqual([{ id: movementId, name: 'Weekly digest' }]);
  });
});
