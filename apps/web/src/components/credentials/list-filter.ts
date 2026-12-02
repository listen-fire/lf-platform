import type { RouterOutputs } from '@/lib/trpc';

export type ListOutput = RouterOutputs['views']['credentials']['list'];
export type CredentialRowFacts = ListOutput['credentials'][number];
export type BuiltInRowFacts = ListOutput['builtIns'][number];
export type ConnectHow = CredentialRowFacts['how'];
export type Users = CredentialRowFacts['users'];

export type Filters = { how: ConnectHow | null; users: Users['kind'] | null };
export type ListItem =
  | { kind: 'credential'; facts: CredentialRowFacts }
  | { kind: 'built-in'; facts: BuiltInRowFacts };

export const NO_FILTERS: Filters = { how: null, users: null };

export function activeFilterCount(filters: Filters): number {
  return (filters.how === null ? 0 : 1) + (filters.users === null ? 0 : 1);
}

export function setByName(facts: CredentialRowFacts): string {
  switch (facts.setBy.kind) {
    case 'person':
      return facts.setBy.name;
    case 'listen-fire':
      return 'Listen-Fire';
    default: {
      const unreachable: never = facts.setBy;
      return unreachable;
    }
  }
}

function sortName(item: ListItem): string {
  return item.kind === 'credential' ? item.facts.name : item.facts.system;
}

export function listItems(data: ListOutput): ListItem[] {
  const items: ListItem[] = [
    ...data.credentials.map((facts): ListItem => ({ kind: 'credential', facts })),
    ...data.builtIns.map((facts): ListItem => ({ kind: 'built-in', facts })),
  ];
  return items.sort((a, b) => sortName(a).localeCompare(sortName(b), 'en', { sensitivity: 'base' }));
}

function peopleNames(users: Users): string[] {
  return users.kind === 'people' ? users.names : [];
}

export function matchesSearch(item: ListItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === '') return true;
  const fields =
    item.kind === 'credential'
      ? [item.facts.name, item.facts.system, item.facts.identity ?? '', setByName(item.facts), ...peopleNames(item.facts.users)]
      : [item.facts.system, item.facts.identity ?? ''];
  return fields.some((field) => field.toLowerCase().includes(needle));
}

/** The filter has one "Sign-in" choice; a row on the team's shared bot signs in too. */
function howChoice(how: ConnectHow): ConnectHow {
  switch (how) {
    case 'shared-bot':
      return 'sign-in';
    case 'sign-in':
    case 'key':
    case 'made-by-listen-fire':
    case 'built-in':
      return how;
    default: {
      const unreachable: never = how;
      return unreachable;
    }
  }
}

export function matchesFilters(item: ListItem, filters: Filters): boolean {
  return (
    (filters.how === null || howChoice(item.facts.how) === filters.how) &&
    (filters.users === null || item.facts.users.kind === filters.users)
  );
}

export function hasLockedRow(items: readonly ListItem[]): boolean {
  return items.some((item) => item.facts.users.kind === 'not-you');
}
