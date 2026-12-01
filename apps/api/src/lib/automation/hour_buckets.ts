export interface HourBucket {
  total: number;
  failed: number;
}

const HOUR_MS = 60 * 60 * 1000;
const HOURS = 24;

/** Runs already counted by how many whole hours before now they started (0 is the last hour). */
export function bucketHours(groups: { hoursAgo: number; status: string; count: number }[]): HourBucket[] {
  const buckets: HourBucket[] = Array.from({ length: HOURS }, () => ({ total: 0, failed: 0 }));
  for (const group of groups) {
    const bucket = buckets[HOURS - 1 - group.hoursAgo];
    if (group.hoursAgo < 0 || bucket === undefined) continue;
    bucket.total += group.count;
    if (group.status === 'failed') bucket.failed += group.count;
  }
  return buckets;
}

/**
 * The last 24 hours of runs, an hour to a bucket counted back from now: oldest
 * first, the last hour last. `partial` and `success` are not failures.
 */
export function bucketRuns(runs: { startedAt: Date; status: string }[], now: Date): HourBucket[] {
  return bucketHours(
    runs.map((run) => ({ hoursAgo: Math.floor((now.getTime() - run.startedAt.getTime()) / HOUR_MS), status: run.status, count: 1 })),
  );
}
