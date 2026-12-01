import { decodeCursor, fillPage } from '../run_history';

type R = { runId: string; startedAt: string };
// Valid uuids: the cursor carries a run id.
const ids = ['f', 'e', 'd', 'c', 'b', 'a'].map((c) => `00000000-0000-4000-8000-${c.repeat(12)}`);
const names = ['f', 'e', 'd', 'c', 'b', 'a'];
const all: R[] = ids.map((id, i) => ({ runId: id, startedAt: new Date(Date.UTC(2026, 11, 1, 12, 0, 6 - i)).toISOString() }));
const idOf = (name: string) => ids[names.indexOf(name)]!;
const fetch = async (after: { startedAt: string; runId: string } | null, n: number) =>
  all.filter((r) => after === null || r.startedAt < after.startedAt).slice(0, n);

it('fills a page past rows the caller may not read', async () => {
  const hidden = [idOf('f'), idOf('e')];
  const page = await fillPage({ limit: 2, fetch, visible: async (rows) => rows.filter((r) => !hidden.includes(r.runId)) });
  expect(page.rows.map((r) => r.runId)).toEqual([idOf('d'), idOf('c')]);
  expect(decodeCursor(page.nextCursor!)).toEqual({ startedAt: all[3]!.startedAt, runId: idOf('c') });
});
it('an empty team is an empty page', async () =>
  expect(await fillPage({ limit: 30, fetch: async () => [], visible: async (r) => r })).toEqual({ rows: [], nextCursor: null }));
it('the last page has no cursor', async () =>
  expect((await fillPage({ limit: 10, fetch, visible: async (r) => r })).nextCursor).toBeNull());
it('a malformed cursor is a bad request', () => expect(() => decodeCursor('nope')).toThrow(/cursor/i));
