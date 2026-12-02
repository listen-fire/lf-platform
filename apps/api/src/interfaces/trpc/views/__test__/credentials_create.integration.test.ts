// The Credentials page's one form, as the browser calls it: the services it
// offers, starting a sign-in, creating a credential from what was entered,
// signed into or made by Listen-Fire, and changing one in place.

import { randomUUID } from 'node:crypto';

import type { Access } from 'principal';

import type { TeamId } from '../../../../generated/kysely/core/Team';
import type { UserId } from '../../../../generated/kysely/core/User';
import type { ExternalServiceCredentialsId } from '../../../../generated/kysely/automations/ExternalServiceCredentials';
import ExternalServiceType from '../../../../generated/kysely/automations/ExternalServiceType';
import { getAutomationsQb, getCoreQb } from '../../../../lib/kysely';
import { Context } from '../../../../services/context';
import { userPrincipal } from '../../../../services/principal';
import { ProvisioningService } from '../../../../services/provisioning';
import { cleanupTeam } from '../../../../test/harness/cleanup';
import { trpc } from '../../trpc';

// The lifecycle hooks call third-party APIs and are not the subject here.
jest.mock('../../../../services/credentials/credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));

const mockStaticModuleCredential = jest.fn(async (_input: unknown) => ({ credentialsId: 'module-credential' }));
jest.mock('../../../../services/credentials/remote_module_connect', () => ({
  ...jest.requireActual('../../../../services/credentials/remote_module_connect'),
  createStaticRemoteModuleCredential: (input: unknown) => mockStaticModuleCredential(input),
}));

import { decryptToken } from '../../../../lib/credentials';
import { getFlowUserId } from '../../../../lib/oauthFlows';
import { storePendingCredentials } from '../../../../lib/pendingCredentials';
import { services } from '../../../../adapters/registry';
import { credentialsRouter } from '../credentials';

type Person = { userId: UserId; access: Access };

let teamId: TeamId;
let member: Person;

async function makeUser(access: Access): Promise<Person> {
  const email = `create-${randomUUID().slice(0, 8)}@example.com`;
  const { userId } = await ProvisioningService.provisionUser({ teamId, email, access });
  return { userId, access };
}

function callerFor() {
  return credentialsRouter(trpc.procedure).createCaller({ authorise: async () => {} });
}

function as<T>(person: Person, fn: (caller: ReturnType<typeof callerFor>) => Promise<T>): Promise<T> {
  const ctx = new Context();
  ctx.bindPrincipal(userPrincipal({ userId: person.userId, teamId, access: person.access }));
  return ctx.runAsync(() => fn(callerFor()));
}

/** The refusal a call ends in, caught inside the context (which re-emits an error it ends in). */
function refusalOf(person: Person, fn: (caller: ReturnType<typeof callerFor>) => Promise<unknown>): Promise<unknown> {
  return as(person, (c) =>
    fn(c).then(
      () => {
        throw new Error('expected the call to be refused');
      },
      (err: unknown) => err,
    ),
  );
}

async function storedRow(id: string) {
  return getAutomationsQb(['external_service_credentials'])
    .selectFrom('external_service_credentials')
    .where('id', '=', id as ExternalServiceCredentialsId)
    .select(['id', 'name', 'credentials', 'set_by_user_id', 'app_id'])
    .executeTakeFirstOrThrow();
}

async function storedCredentials(id: string): Promise<unknown> {
  const row = await storedRow(id);
  return JSON.parse(await decryptToken(row.credentials, id));
}

const AFFINITY = { kind: 'type', type: ExternalServiceType.AFFINITY } as const;
const ONLY_MEMBER = () => [{ kind: 'user' as const, userId: member.userId }];

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    .values({ id: teamId, name: `cred-create-${teamId.slice(0, 8)}` })
    .execute();
  member = await makeUser('write');
});

afterAll(async () => {
  // A Listen-Fire made credential's minted key names its creator with no cascade.
  await getCoreQb(['api_key']).deleteFrom('api_key').where('team_id', '=', teamId).execute();
  await cleanupTeam(teamId);
});

describe('credentials.services', () => {
  it('offers each connectable service with its description', async () => {
    const offered = await as(member, (c) => c.services());
    expect(offered.find((service) => service.system === 'Affinity')).toMatchObject({ ref: AFFINITY, how: 'key' });
  });
});

describe('credentials.create', () => {
  it('create a key credential: stores it, set by the caller, with the use list given', async () => {
    const { id } = await as(member, (c) =>
      c.create({ service: AFFINITY, name: 'affinity_created', use: ONLY_MEMBER(), entry: { kind: 'fields', values: { apiKey: 'k1' } } }),
    );
    const row = await storedRow(id);
    expect(row).toMatchObject({ name: 'affinity_created', set_by_user_id: member.userId });
    expect(await storedCredentials(id)).toEqual({ apiKey: 'k1' });
    expect(await as(member, (c) => c.detail({ id }))).toMatchObject({ users: { kind: 'only-you' } });
  });

  it('create refuses a missing required field, naming it by its label', async () => {
    const refusal = await refusalOf(member, (c) =>
      c.create({ service: AFFINITY, name: 'affinity_missing', use: ONLY_MEMBER(), entry: { kind: 'fields', values: {} } }),
    );
    expect(refusal).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('API key') });
  });

  it('refuses a way in the service does not offer', async () => {
    const refusal = await refusalOf(member, (c) =>
      c.create({ service: AFFINITY, name: 'affinity_made', use: ONLY_MEMBER(), entry: { kind: 'made-by-listen-fire' } }),
    );
    expect(refusal).toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('Affinity') });
  });

  it('create a module static credential: goes through the module credential service', async () => {
    const { id } = await as(member, (c) =>
      c.create({
        service: { kind: 'module', adapterType: 'hubspot', declaredCredential: 'api_key' },
        name: 'team_hubspot',
        use: ONLY_MEMBER(),
        entry: { kind: 'fields', values: { token: 't' } },
      }),
    );
    expect(id).toBe('module-credential');
    expect(mockStaticModuleCredential).toHaveBeenCalledWith(
      expect.objectContaining({
        teamId,
        userId: member.userId,
        adapterType: 'hubspot',
        declaredCredential: 'api_key',
        name: 'team_hubspot',
        use: ONLY_MEMBER(),
        fields: { token: 't' },
      }),
    );
  });

  describe('Attio, on a deployment that signs in to it', () => {
    const before = services.attio;
    beforeAll(() => {
      services.attio = { generateInstallUrl: async () => 'https://attio.example.test/authorize' } as unknown as NonNullable<typeof services.attio>;
    });
    afterAll(() => {
      services.attio = before;
    });

    it('a claimed sign-in records that it was signed in', async () => {
      const claimToken = await storePendingCredentials({ accessToken: 'attio-oauth-secret' }, member.userId);
      const { id } = await as(member, (c) =>
        c.create({ service: { kind: 'type', type: ExternalServiceType.ATTIO }, name: 'attio_created', use: ONLY_MEMBER(), entry: { kind: 'claim', claimToken } }),
      );
      expect(await storedRow(id)).toMatchObject({ app_id: 'attio-oauth' });
    });

    it('refuses typed fields, which only the sign-in replaces here', async () => {
      const refusal = await refusalOf(member, (c) =>
        c.create({
          service: { kind: 'type', type: ExternalServiceType.ATTIO },
          name: 'attio_typed',
          use: ONLY_MEMBER(),
          entry: { kind: 'fields', values: { accessToken: 'typed' } },
        }),
      );
      expect(refusal).toMatchObject({ code: 'BAD_REQUEST' });
    });
  });
});

describe('credentials.change', () => {
  it('change keeps id and name, and stores the new key', async () => {
    const { id } = await as(member, (c) =>
      c.create({ service: AFFINITY, name: 'affinity_changed', use: ONLY_MEMBER(), entry: { kind: 'fields', values: { apiKey: 'k1' } } }),
    );
    const changed = await as(member, (c) => c.change({ id, entry: { kind: 'fields', values: { apiKey: 'k2' } } }));
    expect(changed).toEqual({ id });
    expect(await storedRow(id)).toMatchObject({ name: 'affinity_changed', set_by_user_id: member.userId });
    expect(await storedCredentials(id)).toEqual({ apiKey: 'k2' });
  });

  it('a Listen-Fire made credential changes only its address, keeping its key', async () => {
    const { id } = await as(member, (c) =>
      c.create({
        service: { kind: 'type', type: ExternalServiceType.NATIVE_VALUATIONS },
        name: 'valuations_made',
        use: ONLY_MEMBER(),
        entry: { kind: 'made-by-listen-fire' },
      }),
    );
    const minted = await storedCredentials(id);
    await as(member, (c) => c.change({ id, entry: { kind: 'made-by-listen-fire', baseUrl: 'https://valuations.example.test/api/v1/' } }));
    expect(await storedCredentials(id)).toEqual({ ...(minted as object), baseUrl: 'https://valuations.example.test' });
  });

  it('answers a credential that does not exist as not found', async () => {
    const refusal = await refusalOf(member, (c) => c.change({ id: randomUUID(), entry: { kind: 'fields', values: { apiKey: 'k' } } }));
    expect(refusal).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('credentials.startSignIn', () => {
  const before = services.dropbox;
  afterEach(() => {
    services.dropbox = before;
  });

  it('startSignIn for an unconfigured provider answers unavailable', async () => {
    services.dropbox = undefined;
    expect(await as(member, (c) => c.startSignIn({ service: { kind: 'type', type: ExternalServiceType.DROPBOX } }))).toEqual({ unavailable: true });
  });

  it('a configured provider answers its sign-in address, bound to the caller', async () => {
    const state = `state-${randomUUID()}`;
    services.dropbox = { generateInstallUrl: () => `https://dropbox.example.test/authorize?state=${state}` } as unknown as NonNullable<typeof services.dropbox>;
    expect(await as(member, (c) => c.startSignIn({ service: { kind: 'type', type: ExternalServiceType.DROPBOX } }))).toEqual({
      url: `https://dropbox.example.test/authorize?state=${state}`,
    });
    expect(getFlowUserId(state)).toBe(member.userId);
  });

  it('refuses a service that is not signed into', async () => {
    expect(await refusalOf(member, (c) => c.startSignIn({ service: AFFINITY }))).toMatchObject({ code: 'BAD_REQUEST' });
  });
});
