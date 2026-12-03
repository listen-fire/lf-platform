import {
  adapterMatches,
  addedLine,
  groupedAdapters,
  kindTag,
  mcpRemainingNote,
  sortedAdapters,
  slugFromAddress, type AdapterListItem,
} from '../adapter-items';

function item(overrides: Partial<AdapterListItem>): AdapterListItem {
  return {
    slug: 'attio',
    name: 'Attio',
    description: 'Attio CRM records',
    kind: 'built-in',
    reads: true,
    writes: true,
    listensForEvents: false,
    state: 'ready',
    ...overrides,
  };
}

const attio = item({});
const acme = item({ slug: 'acme_crm', name: 'acme crm', description: 'Our own', kind: 'server' });
const mcp = item({ slug: 'mcp:1', name: 'mcp.example.com', description: '', kind: 'mcp' });
const zeta = item({ slug: 'zeta', name: 'Zeta', description: 'Something else' });

describe('adapterMatches', () => {
  it('matches on name, slug and description', () => {
    expect(adapterMatches(attio, 'crm')).toBe(true);
    expect(adapterMatches(acme, 'acme_crm')).toBe(true);
    expect(adapterMatches(acme, 'OUR')).toBe(true);
    expect(adapterMatches(attio, 'zzz')).toBe(false);
  });

  it('matches everything on an empty query', () => expect(adapterMatches(attio, '  ')).toBe(true));
});

describe('sortedAdapters', () => {
  it('sorts bundled and team items together by name', () =>
    expect(sortedAdapters([zeta, acme, attio]).map((i) => i.slug)).toEqual(['acme_crm', 'attio', 'zeta']));

  it('leaves its input as it was', () => {
    const input = [zeta, attio];
    sortedAdapters(input);
    expect(input).toEqual([zeta, attio]);
  });
});

describe('slugFromAddress', () => {
  it('decodes an encoded slug', () => {
    expect(slugFromAddress('acme%20crm')).toBe('acme crm');
  });

  it('keeps a malformed address as written instead of throwing', () => {
    expect(slugFromAddress('%E0%A4')).toBe('%E0%A4');
  });
});

describe('groupedAdapters', () => {
  it('splits built-ins from what the team installed', () => {
    const groups = groupedAdapters([zeta, acme, attio, mcp]);
    expect(groups.team.map((i) => i.slug)).toEqual(['acme_crm', 'mcp:1']);
    expect(groups.builtIn.map((i) => i.slug)).toEqual(['attio', 'zeta']);
  });
});

describe('kindTag', () => {
  it('tags installed kinds', () => {
    expect(kindTag('server')).toBe('Server');
    expect(kindTag('mcp')).toBe('MCP');
    expect(kindTag('built-in')).toBeNull();
  });
});

describe('addedLine', () => {
  it('says who added it when stored', () => {
    expect(addedLine({ kind: 'built-in', added: null })).toBe('Built in');
    expect(addedLine({ kind: 'server', added: { by: null, on: '2026-12-03T10:00:00.000Z' } })).toBe('Listen-Fire server · added on 3 Dec 2026');
    expect(addedLine({ kind: 'mcp', added: { by: 'Alice', on: '2026-12-03T10:00:00.000Z' } })).toBe('MCP server · added by Alice on 3 Dec 2026');
  });
});

describe('mcpRemainingNote', () => {
  it('counts credentials left', () => {
    expect(mcpRemainingNote(1)).toBe('1 credential still uses it');
    expect(mcpRemainingNote(2)).toBe('2 credentials still use it');
  });
});
