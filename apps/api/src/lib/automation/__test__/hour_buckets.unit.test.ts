import { bucketHours, bucketRuns } from '../hour_buckets';

const now = new Date('2026-12-01T12:30:00Z');
it('24 buckets, oldest first, the current hour last', () => {
  const b = bucketRuns([{ startedAt: new Date('2026-12-01T12:05:00Z'), status: 'success' }, { startedAt: new Date('2026-12-01T12:20:00Z'), status: 'failed' }, { startedAt: new Date('2026-11-30T12:40:00Z'), status: 'success' }], now);
  expect(b).toHaveLength(24);
  expect(b[23]).toEqual({ total: 2, failed: 1 });
  expect(b[0]).toEqual({ total: 1, failed: 0 });
});
it('no runs is 24 empty buckets', () => expect(bucketRuns([], now)).toEqual(Array.from({ length: 24 }, () => ({ total: 0, failed: 0 }))));
it('older than 24 hours is left out', () => expect(bucketRuns([{ startedAt: new Date('2026-11-30T11:59:00Z'), status: 'failed' }], now).every((x) => x.total === 0)).toBe(true));
it('a grouped row counts for each run it stands for', () =>
  expect(bucketHours([{ hoursAgo: 0, status: 'failed', count: 3 }])[23]).toEqual({ total: 3, failed: 3 }));
