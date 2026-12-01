// Time words for the runs list. Days are the viewer's own calendar days.

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

export function groupRunsByDay<T extends { startedAt: string }>(
  rows: T[],
  now: Date,
): { label: string; rows: T[] }[] {
  const today = startOfDay(now);
  const groups: { label: string; day: number; rows: T[] }[] = [];
  for (const row of rows) {
    const day = startOfDay(new Date(row.startedAt));
    const last = groups[groups.length - 1];
    if (last !== undefined && last.day === day) {
      last.rows.push(row);
      continue;
    }
    const label =
      day === today
        ? "Today"
        : day === today - DAY_MS
          ? "Yesterday"
          : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(row.startedAt));
    groups.push({ label, day, rows: [row] });
  }
  return groups.map(({ label, rows: grouped }) => ({ label, rows: grouped }));
}

export function sinceLabel(iso: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function durationLabel(ms: number | null): string {
  if (ms === null) return "";
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}
