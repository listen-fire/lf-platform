// The same records warning against a REAL database: runs that wrote the same
// records within an hour of each other, read through the one place every write passes.

import { sql } from 'kysely';

import type { TeamId } from '../../../generated/kysely/core/Team';

import { getAutomationsQb } from '../../../lib/kysely';
import { cleanupTeam } from '../../../test/harness/cleanup';
import { recordWrite } from '../../lf_store/listens';
import { recordsKept, sameRecordsRuns } from '../same_records';
import { makeListen, makeMovement, makeRun, makeTeam } from './run_history_fixtures';

const T0 = new Date('2026-12-01T10:00:00Z');
const after = (seconds: number) => new Date(T0.getTime() + seconds * 1000).toISOString();

describe('same records warning', () => {
  let teamId: TeamId;
  let listen: string;
  const write = (runId: string, externalId: string, at: string, recordType = 'Person') =>
    recordWrite({ tenant: teamId }, { adapter: 'affinity', recordType, externalId, runId, depth: 0, at, forgetBefore: '2020-01-01T00:00:00Z' });

  const storedExternalIds = async () =>
    (await sql<{ external_id: string }>`select external_id from automations.run_written_record where team_id = ${teamId}::uuid`.execute(getAutomationsQb(['run_written_record']))).rows.map((r) => r.external_id);

  beforeEach(async () => {
    teamId = await makeTeam();
    listen = await makeListen(teamId, await makeMovement(teamId, 'triage'));
  });
  afterEach(async () => {
    await cleanupTeam(teamId);
  });

  it('finds the runs that wrote the same records within an hour, and only those', async () => {
    const [a, b, c, d] = [await makeRun(teamId, { triggerId: listen }), await makeRun(teamId, { triggerId: listen }), await makeRun(teamId, { triggerId: listen }), await makeRun(teamId, { triggerId: listen })];
    await write(a, '123', after(0));
    await write(a, '900', after(0));
    await write(b, '123', after(1));
    await write(c, '123', after(90 * 60));
    await write(d, '555', after(2));
    expect(await sameRecordsRuns({ teamId, runId: a })).toEqual([
      { runId: b, automationId: expect.any(String), automationName: 'triage', at: after(1), sharedRecords: 1 },
    ]);
    expect(await sameRecordsRuns({ teamId, runId: d })).toEqual([]);
  });

  it('writing the same record twice in one run keeps one row', async () => {
    const a = await makeRun(teamId, { triggerId: listen });
    await write(a, '123', after(0));
    await write(a, '123', after(5));
    expect(await storedExternalIds()).toHaveLength(1);
  });

  it('a run with no writes has no matches', async () => {
    expect(await sameRecordsRuns({ teamId, runId: await makeRun(teamId, { triggerId: listen }) })).toEqual([]);
  });

  it('drops a run whose automation the caller may not read', async () => {
    const [a, b] = [await makeRun(teamId, { triggerId: listen }), await makeRun(teamId, { triggerId: listen })];
    await write(a, '123', after(0));
    await write(b, '123', after(1));
    expect(await sameRecordsRuns({ teamId, runId: a, visible: async () => [] })).toEqual([]);
  });

  it('forgets what was written more than 30 days ago on the next write', async () => {
    const old = await makeRun(teamId, { triggerId: listen });
    await sql`insert into automations.run_written_record (team_id, run_id, adapter, record_type, external_id, at)
      values (${teamId}::uuid, ${old}, 'affinity', 'Person', '1', now() - interval '31 days')`.execute(getAutomationsQb(['run_written_record']));
    await write(await makeRun(teamId, { triggerId: listen }), '2', new Date().toISOString());
    expect(await storedExternalIds()).toEqual(['2']);
  });

  it('says whether a run is young enough for its writes to be kept', () => {
    expect(recordsKept(new Date(), new Date())).toBe(true);
    expect(recordsKept(new Date(Date.now() - 31 * 24 * 3600_000))).toBe(false);
  });
});
