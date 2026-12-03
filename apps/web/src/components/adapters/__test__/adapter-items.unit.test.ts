import { adapterMatches, sortedAdapters, slugFromAddress, type AdapterListItem } from '../adapter-items';

function item(overrides: Partial<AdapterListItem>): AdapterListItem {
  return {
    slug: 'attio',
    name: 'Attio',
    description: 'Attio CRM records',
    origin: 'bundled',
    reads: true,
    writes: true,
    listensForEvents: false,
    state: 'ready',
    ...overrides,
  };
}

const attio = item({});
const acme = item({ slug: 'acme_crm', name: 'acme crm', description: 'Our own', origin: 'team' });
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
