// The words the runs list uses for a run: what it did, what fired it, whether it
// can be run again. Pure, so the list (a SQL projection, never the trace) can
// hand in just the few values these read.

import { isWriteEffect } from 'movement-engine/public/trace';

export type RunOutcome = 'running' | 'paused' | 'succeeded' | 'partial' | 'failed';

/** One planned write, as the list's SQL projection returns it: adapter, record type, kind or outcome, committed. */
export type WriteGlance = { a: string; t: string; k: string; c: boolean };

export const SYSTEM_LABELS: Record<string, string> = {
  gmail: 'Gmail',
  slack: 'Slack',
  email: 'email',
  affinity: 'Affinity',
  attio: 'Attio',
  airtable: 'Airtable',
};

/** Records that are messages people read, keyed `adapter:RecordType`: a re-run sends them again. */
export const SENT_RECORDS: Record<string, string> = {
  'slack:Message': 'Slack message',
  'email:Email': 'email',
};

export function systemLabel(adapter: string): string {
  const known = SYSTEM_LABELS[adapter];
  if (known !== undefined) return known;
  return adapter.length === 0 ? adapter : adapter[0]!.toUpperCase() + adapter.slice(1);
}

function plural(count: number, noun: string): string {
  return count === 1 ? `${count} ${noun}` : `${count} ${noun}s`;
}

export function summariseWrites(input: { outcome: RunOutcome; dryRun: boolean; writes: WriteGlance[] }): string {
  const effects = input.writes.filter((w) => isWriteEffect({ kind: w.k }));
  if (input.dryRun) {
    return effects.length === 0 ? 'no records written' : `${plural(effects.length, 'write')} rehearsed, none landed`;
  }
  const landed = effects.filter((w) => w.c);
  const sent = new Map<string, number>();
  let records = 0;
  for (const w of landed) {
    const noun = SENT_RECORDS[`${w.a}:${w.t}`];
    if (noun === undefined) records += 1;
    else sent.set(noun, (sent.get(noun) ?? 0) + 1);
  }
  const parts = [
    ...(records > 0 ? [`${plural(records, 'record')} written`] : []),
    ...[...sent].map(([noun, count]) => `${plural(count, noun)} sent`),
  ];
  if (parts.length === 0) return input.outcome === 'failed' ? 'stopped before writing any records' : 'no records written';
  const said = parts.join(', ');
  return input.outcome === 'failed' ? `stopped after ${said}` : said;
}

/** `FundingRounds` to `funding round`: the edge's name as a singular, lower case phrase. */
function edgeNoun(edge: string | null): string {
  if (edge === null || edge.length === 0) return 'event';
  const words = edge
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/\s+/);
  const last = words.length - 1;
  const word = words[last]!;
  words[last] = word.endsWith('ies') ? `${word.slice(0, -3)}y` : word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
  return words.join(' ');
}

function withArticle(phrase: string): string {
  return `${/^[aeiou]/i.test(phrase) ? 'an' : 'a'} ${phrase}`;
}

export function firedByPhrase(input: { adapterType: string | null; edge: string | null; who: string | null; kind: string | null }): string {
  switch (input.adapterType) {
    case null:
      return 'from an event';
    case 'manual':
      return 'started by hand';
    case 'cron':
      return 'from the schedule';
    case 'system': {
      if (input.who === null) return 'from another automation';
      if (input.kind === 'Run Failed') return `from ${input.who} failing`;
      if (input.kind === 'Run Paused') return `from ${input.who} pausing`;
      return `from ${input.who}`;
    }
    default: {
      const what = `${withArticle(`${systemLabel(input.adapterType)} ${edgeNoun(input.edge)}`)}`;
      return input.who === null ? `from ${what}` : `from ${what} from ${input.who}`;
    }
  }
}

/** A finished run that kept its delivery and did not start by hand: its stored event can run again. */
export function isRerunnable(input: { outcome: RunOutcome; deliveryId: string | null; adapterType: string | null }): boolean {
  const finished = input.outcome === 'succeeded' || input.outcome === 'partial' || input.outcome === 'failed';
  return finished && input.deliveryId !== null && input.adapterType !== 'manual';
}
