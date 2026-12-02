// The editor's catalog against a REAL database: a saved automation's text
// reaches a person only when its read list admits them, through both catalog
// routes. A program that imports a library its author may not read still
// checks, because a release pin is checked on the server.

import { randomUUID } from 'node:crypto';

import type { TeamId } from '../../../../generated/kysely/core/Team';

import { LANGUAGE_VERSION } from 'movement-lang';
import { getAutomationsQb, getCoreQb } from '../../../../lib/kysely';
import { Context } from '../../../../services/context';
import { userPrincipal } from '../../../../services/principal';
import { StatementStore } from '../../../../services/access/statement';
import { stateTeamDefaults } from '../../../../test/harness/access';
import { cleanupTeam } from '../../../../test/harness/cleanup';
import { makeTeam } from '../../../../services/interaction/__test__/run_history_fixtures';
import { trpc } from '../../trpc';
import { movementRouter } from '../movement';

type Actor = { userId: string; teamId: TeamId; access: 'read' | 'write' | 'admin' };

const LIBRARY = ['export function greeting(who: <text>) {', '  return who', '}'].join('\n');

const IMPORTER = [
  'import { manual } from adapters',
  'import { greeting } from "lib/words"',
  '',
  'runs = connect manual',
  '',
  'function noted(go: <runs-[:Invocations]->>) {',
  '  said = greeting(go.Text)',
  '}',
  '',
  'listen to runs-[:Invocations]-> fire noted',
].join('\n');

async function makeUser(teamId: TeamId, access: Actor['access']): Promise<Actor> {
  const userId = randomUUID();
  await getCoreQb(['user'])
    .insertInto('user')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: userId, default_team_id: teamId, username: `cat-${userId.slice(0, 8)}`, granted_access_at: new Date() } as any)
    .execute();
  await getCoreQb(['team_membership'])
    .insertInto('team_membership')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id: randomUUID(), user_id: userId, team_id: teamId, access } as any)
    .execute();
  return { userId, teamId, access };
}

async function makeFile(teamId: TeamId, name: string, source: string): Promise<string> {
  const id = randomUUID();
  await getAutomationsQb(['movement'])
    .insertInto('movement')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .values({ id, team_id: teamId, name, source, language_version: LANGUAGE_VERSION } as any)
    .execute();
  return id;
}

function movementFor(actor: Actor) {
  const ctx = new Context();
  ctx.bindPrincipal(userPrincipal(actor));
  const caller = movementRouter(trpc.procedure).createCaller({ authorise: async () => {} });
  return {
    catalog: () => ctx.runAsync(() => caller.catalog()),
    catalogForSource: (source: string) => ctx.runAsync(() => caller.catalogForSource({ source })),
    check: (source: string) => ctx.runAsync(() => caller.check({ source })),
  };
}

describe('the editor catalog honours read lists', () => {
  let teamId: TeamId;
  let owner: Actor;
  let outsider: Actor;

  beforeEach(async () => {
    teamId = await makeTeam();
    owner = await makeUser(teamId, 'write');
    outsider = await makeUser(teamId, 'write');
    const library = await makeFile(teamId, 'lib/words', LIBRARY);
    // The library is the owner's alone; its use list lets the team import it.
    for (const verb of ['read', 'write'] as const) {
      await StatementStore.replaceGrants({ thing: 'automation', id: library }, { teamId, verb, grantees: [{ kind: 'user', userId: owner.userId }] });
    }
    await StatementStore.replaceGrants({ thing: 'automation', id: library }, { teamId, verb: 'use', grantees: [{ kind: 'team' }] });
    const importer = await makeFile(teamId, 'greeter', IMPORTER);
    await stateTeamDefaults({ thing: 'automation', id: importer }, teamId);
  });

  afterEach(async () => {
    await getCoreQb(['team_membership']).deleteFrom('team_membership').where('team_id', '=', teamId).execute();
    await cleanupTeam(teamId);
  });

  it('a member outside the read list is not sent the library, through either route', async () => {
    const routes = movementFor(outsider);
    const skeleton = await routes.catalog();
    expect(skeleton.snapshot.files?.['lib/words']).toBeUndefined();
    expect(skeleton.snapshot.files?.greeter?.source).toBe(IMPORTER);

    const typed = await routes.catalogForSource(IMPORTER);
    expect(typed.snapshot.files?.['lib/words']).toBeUndefined();
    expect(JSON.stringify(typed)).not.toContain('return who');
  });

  it('a member inside the read list is sent the library', async () => {
    const routes = movementFor(owner);
    expect((await routes.catalog()).snapshot.files?.['lib/words']?.source).toBe(LIBRARY);
    expect((await routes.catalogForSource(IMPORTER)).snapshot.files?.['lib/words']?.source).toBe(LIBRARY);
  });

  it('the importer still checks for a member who may not read the library', async () => {
    const { diagnostics } = await movementFor(outsider).check(IMPORTER);
    expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
});
