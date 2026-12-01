import { readableOwned } from '../access_route';
import { Whose } from '../../services/access/whose';

/** The runs whose automation the caller may read. */
export async function readableRuns<T extends { runId: string }>(runs: T[], teamId: string): Promise<T[]> {
  const owners = await Whose.automationsOfRuns({ runIds: runs.map((r) => r.runId), teamIds: [teamId] });
  return readableOwned(runs, { owners, keyOf: (r) => r.runId, teamIds: [teamId] });
}
