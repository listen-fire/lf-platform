// What a refresh or a removal of a connected system (a module reached by
// `connect #slug`) would break, for automations on the current release and for
// one carried on 0.15, against a real database and the fake CRM server.

import { randomUUID } from 'node:crypto';

import type { TeamId } from '../../../../../generated/kysely/core/Team';
import type { MovementId } from '../../../../../generated/kysely/automations/Movement';

import { getAutomationsQb, getCoreQb } from '../../../../../lib/kysely';
import { cleanupTeam } from '../../../../../test/harness/cleanup';
import {
  FAKE_CRM_ADAPTER_TYPE,
  FAKE_CRM_COMPANY_TYPE,
  fakeCrmManifest,
  startFakeCrmServer,
  type FakeCrmServer,
} from '../../../../../scripts/dev/fake_crm_adapter';

jest.mock('../../../../credentials/credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));
// Who may read which automation is the access layer's; none here.
jest.mock('../../../../access/decide', () => ({
  ...jest.requireActual('../../../../access/decide'),
  readableIds: async () => new Set<string>(),
}));
jest.mock('../../../../../lib/slack', () => ({
  sendSlackNotification: async () => undefined,
}));

import { LANGUAGE_VERSION } from 'movement-lang';

import type { UserId } from '../../../../../generated/kysely/core/User';

import type { CatalogAudience } from '../../../movement/audience';
import { validateMovementForTeam } from '../../../movement/authoring';
import { adapterInstanceIsWarm } from '../../../movement/instance_cache';
import { mintMovementVersionIfChanged } from '../../../movement/version_store';
import { dependentAutomations } from '../dependents';
import { installRemoteAdapterFromManifest } from '../install';
import type { RemoteAdapterManifestFile } from '../manifest';
import { getRemoteAdapter, parseStoredManifest } from '../store';

const CARRIED_PIN = '0.15.3';
const everyone: CatalogAudience = { for: 'run' };

const WRITES_COMPANY = `df = connect #${FAKE_CRM_ADAPTER_TYPE}

function add(go: <manual-[:Invocations]->>) {
  write df-[:\`${FAKE_CRM_COMPANY_TYPE}\`]-> {
    Name: "Vireo Robotics"
  }
}

listen to manual-[:Invocations]-> fire add
`;

const LISTENS_COMPANY = `df = connect #${FAKE_CRM_ADAPTER_TYPE}

function seen(company: <df-[:\`${FAKE_CRM_COMPANY_TYPE}\`]->>) {
  return company.Name
}

listen to df-[:\`${FAKE_CRM_COMPANY_TYPE}\`]-> fire seen
`;

const UPDATES_COMPANY = `df = connect #${FAKE_CRM_ADAPTER_TYPE}

function rename(company: <df-[:\`${FAKE_CRM_COMPANY_TYPE}\`]->>) {
  write company {
    Name: "Renamed"
  }
}

listen to df-[:\`${FAKE_CRM_COMPANY_TYPE}\`]-> fire rename
`;

let teamId: TeamId;
let crm: FakeCrmServer;
let stored: RemoteAdapterManifestFile;

async function seed(input: { name: string; languageVersion: string; source: string }): Promise<void> {
  const movementId = randomUUID() as MovementId;
  await getAutomationsQb(['movement'])
    .insertInto('movement')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: movementId, team_id: teamId, name: input.name, source: input.source, description: '', language_version: input.languageVersion } as any)
    .execute();
  await mintMovementVersionIfChanged({ teamId, movementId, source: input.source, languageVersion: input.languageVersion });
}

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: teamId, name: `dependents-sys-${teamId.slice(0, 8)}` } as any)
    .execute();
  crm = await startFakeCrmServer({ secret: 'dependents-secret' });
  await installRemoteAdapterFromManifest({
    teamId,
    userId: null,
    manifest: fakeCrmManifest(crm.baseUrl),
    secret: 'dependents-secret',
    use: [{ kind: 'team' }],
  });
  const row = await getRemoteAdapter({ teamId, adapterType: FAKE_CRM_ADAPTER_TYPE });
  const parsed = row === null ? undefined : parseStoredManifest(row);
  if (parsed === undefined || !parsed.ok) throw new Error('the CRM module is stored');
  stored = parsed.manifest;
  await seed({ name: 'current writer', languageVersion: LANGUAGE_VERSION, source: WRITES_COMPANY });
  await seed({ name: 'carried writer', languageVersion: CARRIED_PIN, source: WRITES_COMPANY });
  await seed({ name: 'current updater', languageVersion: LANGUAGE_VERSION, source: UPDATES_COMPANY });
  await seed({ name: 'carried updater', languageVersion: CARRIED_PIN, source: UPDATES_COMPANY });
  await seed({ name: 'current listener', languageVersion: LANGUAGE_VERSION, source: LISTENS_COMPANY });
  await seed({ name: 'carried listener', languageVersion: CARRIED_PIN, source: LISTENS_COMPANY });
}, 60_000);

afterAll(async () => {
  await crm.close().catch(() => {});
  await cleanupTeam(teamId);
});

const dependents = (proposed: RemoteAdapterManifestFile | null, audience: CatalogAudience = everyone) =>
  dependentAutomations({ teamId, slug: FAKE_CRM_ADAPTER_TYPE, packageTag: null, proposed, audience });

const withoutMethod = (method: string): RemoteAdapterManifestFile => ({ ...stored, methods: stored.methods.filter((m) => m !== method) });

const names = (list: { name: string }[]) => list.map((item) => item.name).sort();
const CURRENT = ['current listener', 'current updater', 'current writer'];
const CARRIED = ['carried listener', 'carried updater', 'carried writer'];

describe('the automations a connected system change would break', () => {
  it('an unchanged module breaks nothing and leaves nothing unverified', async () => {
    expect(await dependents(stored)).toEqual({ breaking: [], hiddenBreaking: 0, unverified: [], hiddenUnverified: 0, checked: 6 });
  });

  it('a removal breaks every automation that connects it, current and carried', async () => {
    const d = await dependents(null);
    expect(names(d.breaking)).toEqual([...CARRIED, ...CURRENT]);
    expect(d.unverified).toEqual([]);
  });

  it('a removal reads as breaking even when the adapter instance is warm in the cache', async () => {
    const warmed = await validateMovementForTeam({ teamId, source: UPDATES_COMPANY, audience: everyone });
    expect(warmed.ok).toBe(true);
    expect(adapterInstanceIsWarm({ adapterType: FAKE_CRM_ADAPTER_TYPE, teamId })).toBe(true);
    expect(names((await dependents(null)).breaking)).toEqual([...CARRIED, ...CURRENT]);
  });

  it('a refresh that drops update-by-id breaks the current automation that updates, even with the stored adapter warm', async () => {
    expect((await validateMovementForTeam({ teamId, source: UPDATES_COMPANY, audience: everyone })).ok).toBe(true);
    expect(adapterInstanceIsWarm({ adapterType: FAKE_CRM_ADAPTER_TYPE, teamId })).toBe(true);
    const d = await dependents(withoutMethod('updateRecord'));
    expect(names(d.breaking)).toEqual(['current updater']);
    expect(d.breaking[0]?.errors.join(' ')).toMatch(/can't update records in place/);
  });

  it('a refresh that changes the module leaves the carried automations unverified, named, never counted as safe', async () => {
    const d = await dependents(withoutMethod('updateRecord'));
    expect(names(d.unverified)).toEqual(CARRIED);
    expect(d.hiddenUnverified).toBe(0);
  });

  it('a refresh that changes nothing a current automation uses breaks nothing', async () => {
    expect((await dependents(withoutMethod('deleteRecord'))).breaking).toEqual([]);
  });

  it('carried automations the caller may not read are counted, not named', async () => {
    const caller = { for: { userId: randomUUID() as UserId, teamId, access: 'admin' as const, scopes: ['*'], pinnedTeamId: null } };
    const d = await dependents(withoutMethod('updateRecord'), caller);
    expect(d).toMatchObject({ breaking: [], hiddenBreaking: 1, unverified: [], hiddenUnverified: 3 });
  });
});
