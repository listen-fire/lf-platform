// Who last set a credential, and when: a person adding or replacing a key
// records them; a background token refresh leaves the record alone.

import { randomUUID } from 'node:crypto';

import type { TeamId } from '../../../generated/kysely/core/Team';
import type { UserId } from '../../../generated/kysely/core/User';
import type { ExternalServiceCredentialsId } from '../../../generated/kysely/automations/ExternalServiceCredentials';
import ExternalServiceType from '../../../generated/kysely/automations/ExternalServiceType';
import { getAutomationsQb, getCoreQb } from '../../../lib/kysely';
import { encryptToken } from '../../../lib/credentials';

// The lifecycle hooks call third-party APIs and are not the subject here.
jest.mock('../credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));

import { persistCredential, updateStoredCredential } from '../persist_credential';
import { postgresSecrets } from '../secrets_postgres';
import { ensureSharedTelegramTeamCredential } from '../../translation_graph/adapters/telegram/handshake';
import { cleanupTeam } from '../../../test/harness/cleanup';

let teamId: TeamId;
const userA = randomUUID() as UserId;
const userB = randomUUID() as UserId;

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: teamId, name: `set-by-test-${teamId.slice(0, 8)}` } as any)
    .execute();
});

afterAll(async () => {
  await getAutomationsQb(['external_service_credentials'])
    .deleteFrom('external_service_credentials')
    .where('team_id', '=', teamId)
    .execute();
  await cleanupTeam(teamId);
});

const rowOf = (id: string) =>
  getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('id', '=', id as ExternalServiceCredentialsId)
    .select(['set_by_user_id', 'set_at', 'updated_at'])
    .executeTakeFirstOrThrow();

const addAs = (userId: UserId, name: string) =>
  persistCredential({
    teamId,
    userId,
    name,
    type: ExternalServiceType.REMOTE,
    credentials: { secret: 'one' },
    use: [{ kind: 'team' as const }],
  });

describe('who last set a credential', () => {
  it('add records the adder', async () => {
    const id = await addAs(userA, 'added');
    const row = await rowOf(id);
    expect(row.set_by_user_id).toBe(userA);
    expect(Math.abs(row.set_at.getTime() - Date.now())).toBeLessThan(5000);
  });

  it('adding the Telegram team bot records the adder', async () => {
    const added = await ensureSharedTelegramTeamCredential({ teamId, userId: userA, use: [{ kind: 'team' }] });
    if (!('id' in added)) throw new Error('the team bot should be added');
    const row = await rowOf(added.id);
    expect(row.set_by_user_id).toBe(userA);
    expect(Math.abs(row.set_at.getTime() - Date.now())).toBeLessThan(5000);
  });

  it('update records the updater and moves updated_at', async () => {
    const id = await addAs(userA, 'updated');
    const before = await rowOf(id);
    await new Promise((resolve) => setTimeout(resolve, 20));
    await updateStoredCredential({
      teamId,
      id,
      name: 'updated',
      encrypted: await encryptToken(JSON.stringify({ secret: 'two' }), id),
      identifier: null,
      setBy: userB,
    });
    const after = await rowOf(id);
    expect(after.set_by_user_id).toBe(userB);
    expect(after.set_at.getTime()).toBeGreaterThan(before.set_at.getTime());
    expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
  });

  it('refresh does not move set by', async () => {
    const id = await addAs(userA, 'refreshed');
    const before = await rowOf(id);
    const store = postgresSecrets({ teamId });
    const seen = await store.resolve(id);
    if (seen === null) throw new Error('the row should resolve');
    await new Promise((resolve) => setTimeout(resolve, 20));
    const outcome = await store.writeBack(id, { secret: 'rotated' }, seen.version);
    expect(outcome.kind).toBe('written');
    const after = await rowOf(id);
    expect(after.set_by_user_id).toBe(userA);
    expect(after.set_at.getTime()).toBe(before.set_at.getTime());
    expect(after.updated_at.getTime()).toBeGreaterThan(before.updated_at.getTime());
  });
});
