import type { FieldMode, StepFacts } from '@listen-fire/bpmn';

/**
 * A step's fact sheet in the panel's words: a badge for its kind, where it is
 * written, and the rows that say what it does. Values stay the program's own
 * text; only the field modes are put into words.
 */

export interface StepRow {
  label: string;
  value: string;
  note?: string;
}

export type StepBadge = 'AI' | 'Read' | 'Write' | 'Decision' | 'Failure' | 'Step';

export interface StepSheet {
  badge: StepBadge;
  heading: string;
  result?: string;
  where: string;
  system?: { name: string; icon?: string };
  rowsTitle?: 'Sets' | 'Asks the AI for' | 'Branches';
  rows: StepRow[];
  /** The statement as written, for a step with no rows to show. */
  source?: string;
  /** The values the step reads whose own statements are not drawn, each
   *  named with the systems it was read from and the statement that built it. */
  builtFrom?: Array<{ label: string; source: string }>;
}

type Use = NonNullable<StepFacts['uses']>[number];

function builtFromRow(use: Use): { label: string; source: string } {
  const from = use.from ?? [];
  return { label: from.length === 0 ? use.name : `${use.name}, from ${spokenList(from)}`, source: use.source };
}

function spokenList(items: readonly string[]): string {
  const last = items.at(-1);
  return items.length < 2 || last === undefined ? items.join('') : `${items.slice(0, -1).join(', ')} and ${last}`;
}

export function badgeOf(kind: StepFacts['kind']): StepBadge {
  switch (kind) {
    case 'ai':
      return 'AI';
    case 'read':
      return 'Read';
    case 'write':
      return 'Write';
    case 'decision':
      return 'Decision';
    case 'failure':
      return 'Failure';
    case 'plain':
      return 'Step';
    default:
      return unhandled(kind);
  }
}

export function describeStep(facts: StepFacts): StepSheet {
  const { start, end } = facts.lines;
  const lines = start === end ? `line ${start}` : `lines ${start}–${end}`;
  const base = {
    badge: badgeOf(facts.kind),
    heading: facts.title,
    ...(facts.result === undefined ? {} : { result: facts.result }),
    where: facts.file === undefined ? lines : `${lines} in ${facts.file}`,
    ...(facts.system === undefined ? {} : { system: facts.system }),
    ...(facts.uses === undefined || facts.uses.length === 0 ? {} : { builtFrom: facts.uses.map(builtFromRow) }),
  };
  if (facts.sets !== undefined && facts.sets.length > 0) {
    return {
      ...base,
      rowsTitle: 'Sets',
      rows: facts.sets.map((set) => {
        const note = noteOf(set.mode);
        // A spread line writes every field of a record; its own text is the record's name.
        const row = set.from === undefined ? { label: set.field, value: set.value } : { label: `...${set.from}`, value: `every field of ${set.from}` };
        return note === undefined ? row : { ...row, note };
      }),
    };
  }
  if (facts.extracts !== undefined && facts.extracts.length > 0) {
    return { ...base, rowsTitle: 'Asks the AI for', rows: facts.extracts.map((field) => ({ label: field.field, value: field.type ?? 'any value' })) };
  }
  if (facts.branches !== undefined && facts.branches.length > 0) {
    return {
      ...base,
      rowsTitle: 'Branches',
      rows: facts.branches.map((condition, index) => ({ label: index === 0 ? 'if' : 'else if', value: condition })),
    };
  }
  return { ...base, rows: [], source: facts.source };
}

function noteOf(mode: FieldMode): string | undefined {
  switch (mode) {
    case 'replace':
      return undefined;
    case 'fill':
      return 'only if empty';
    case 'append':
      return 'added';
    case 'append-missing':
      return 'added if missing';
    default:
      return unhandled(mode);
  }
}

function unhandled(value: never): never {
  throw new Error(`unhandled case: ${JSON.stringify(value)}`);
}
