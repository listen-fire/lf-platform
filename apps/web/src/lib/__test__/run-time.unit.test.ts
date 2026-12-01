import { durationLabel, groupRunsByDay, sinceLabel } from '../run-time';

const now = new Date('2026-12-01T12:00:00Z');
it('groups newest first by calendar day', () => {
  const rows = [{ startedAt: '2026-12-01T11:00:00Z' }, { startedAt: '2026-12-01T09:00:00Z' }, { startedAt: '2026-11-30T12:00:00Z' }, { startedAt: '2026-11-27T12:00:00Z' }];
  expect(groupRunsByDay(rows, now).map((g) => [g.label, g.rows.length])).toEqual([['Today', 2], ['Yesterday', 1], ['27 Nov', 1]]);
});
it('no rows, no groups', () => expect(groupRunsByDay([], now)).toEqual([]));
it('sinceLabel', () => {
  expect(sinceLabel('2026-12-01T11:59:30Z', now)).toBe('just now');
  expect(sinceLabel('2026-12-01T11:21:00Z', now)).toBe('39m ago');
  expect(sinceLabel('2026-12-01T04:00:00Z', now)).toBe('8h ago');
});
it('durationLabel', () => {
  expect(durationLabel(167_000)).toBe('2m 47s');
  expect(durationLabel(3_100)).toBe('3.1s');
  expect(durationLabel(null)).toBe('');
});
