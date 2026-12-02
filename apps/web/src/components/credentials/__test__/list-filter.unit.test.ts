import {
  hasLockedRow,
  listItems,
  matchesFilters,
  matchesSearch,
  NO_FILTERS,
  type BuiltInRowFacts,
  type CredentialRowFacts,
  type ListOutput,
} from '../list-filter';

function credential(overrides: Partial<CredentialRowFacts>): CredentialRowFacts {
  return {
    id: 'c1',
    name: 'deal_flow_gmail',
    system: 'Gmail',
    icon: { serviceType: 'GOOGLE_GMAIL' },
    how: 'sign-in',
    identity: 'deals@northfield.vc',
    setBy: { kind: 'person', name: 'Alice Chen' },
    setAt: '2026-11-14T10:00:00.000Z',
    users: { kind: 'team' },
    locked: false,
    ...overrides,
  };
}

const whatsapp: BuiltInRowFacts = {
  channel: 'whatsapp',
  system: 'WhatsApp',
  identity: '+44 7700 900123',
  how: 'built-in',
  users: { kind: 'team' },
};

const gmail = { kind: 'credential', facts: credential({}) } as const;
const telegram = {
  kind: 'credential',
  facts: credential({ id: 'c2', name: 'telegram', system: 'Telegram', how: 'shared-bot', identity: 'Shared bot' }),
} as const;

describe('matchesSearch', () => {
  it('finds a row by its mailbox, its setter and its system, ignoring case', () => {
    expect(matchesSearch(gmail, 'DEALS@north')).toBe(true);
    expect(matchesSearch(gmail, 'alice')).toBe(true);
    expect(matchesSearch(gmail, 'gmail')).toBe(true);
    expect(matchesSearch(gmail, 'slack')).toBe(false);
  });

  it('finds a row by a person who may use it', () => {
    const shared = { kind: 'credential', facts: credential({ users: { kind: 'people', names: ['Ben', 'Alice'] } }) } as const;
    expect(matchesSearch(shared, 'ben')).toBe(true);
  });
});

describe('matchesFilters', () => {
  it('keeps a shared bot row under the Sign-in choice', () => {
    const filters = { ...NO_FILTERS, how: 'sign-in' } as const;
    expect(matchesFilters(telegram, filters)).toBe(true);
    expect(matchesFilters(gmail, filters)).toBe(true);
    expect(matchesFilters({ kind: 'built-in', facts: whatsapp }, filters)).toBe(false);
  });

  it('filters on who may use it', () => {
    const mine = { kind: 'credential', facts: credential({ users: { kind: 'only-you' } }) } as const;
    expect(matchesFilters(mine, { how: null, users: 'only-you' })).toBe(true);
    expect(matchesFilters(gmail, { how: null, users: 'only-you' })).toBe(false);
  });
});

describe('listItems', () => {
  it('sorts alphabetically with built-ins mixed in by system name', () => {
    const data: ListOutput = {
      credentials: [credential({ id: 'z', name: 'zeta' }), credential({ id: 'a', name: 'alpha' })],
      builtIns: [whatsapp],
    };
    expect(listItems(data).map((i) => (i.kind === 'credential' ? i.facts.name : i.facts.system))).toEqual([
      'alpha',
      'WhatsApp',
      'zeta',
    ]);
  });
});

describe('hasLockedRow', () => {
  it('is true only when a row is not usable by the viewer', () => {
    expect(hasLockedRow([gmail])).toBe(false);
    expect(hasLockedRow([gmail, { kind: 'credential', facts: credential({ users: { kind: 'not-you' }, locked: true }) }])).toBe(true);
  });
});
