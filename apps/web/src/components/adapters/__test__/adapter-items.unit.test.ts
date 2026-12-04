import {
  accessLine,
  adapterMatches,
  addedLine,
  connectLineFor,
  firstSentence,
  groupedAdapters,
  kindTag,
  mcpRemainingNote,
  saysMore,
  sortedAdapters,
  slugFromAddress,
  type AdapterDetail,
  type AdapterListItem,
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

  it('tags an installed kind whose date is not stored', () => {
    expect(addedLine({ kind: 'server', added: null })).toBe('Listen-Fire server');
  });
});

describe('mcpRemainingNote', () => {
  it('counts credentials left', () => {
    expect(mcpRemainingNote(1)).toBe('1 credential still uses it');
    expect(mcpRemainingNote(2)).toBe('2 credentials still use it');
  });
});

describe('firstSentence', () => {
  it('ends at the first full stop before a capital', () => {
    expect(firstSentence('Messages in the mailbox, newest first. Each carries its thread.')).toBe('Messages in the mailbox, newest first.');
  });

  it('ends at a question or exclamation mark too', () => {
    expect(firstSentence('Is it read? Then mark it.')).toBe('Is it read?');
    expect(firstSentence('Sends at once! No draft is kept.')).toBe('Sends at once!');
  });

  it('runs past an abbreviation followed by a lowercase word', () => {
    expect(firstSentence('A label, e.g. a folder name, on the message. More here.')).toBe('A label, e.g. a folder name, on the message.');
  });

  it('runs past a full stop inside parentheses and quotes', () => {
    const text = 'The sender as written ("Rita Okoye" <rita@example.com>. Or a bare address. As Gmail shows it). Used for replies.';
    expect(firstSentence(text)).toBe('The sender as written ("Rita Okoye" <rita@example.com>. Or a bare address. As Gmail shows it).');
    expect(firstSentence('Quoted "like this. Then that." as is. Next.')).toBe('Quoted "like this. Then that." as is.');
  });

  it('runs past a full stop inside backticks', () => {
    expect(firstSentence('Matched with `subject. Re` in front. Then the rest.')).toBe('Matched with `subject. Re` in front.');
  });

  it('is the whole text when nothing ends a sentence', () => {
    expect(firstSentence('Messages in the mailbox, newest first')).toBe('Messages in the mailbox, newest first');
    expect(firstSentence('Version 2.5 of the API.')).toBe('Version 2.5 of the API.');
  });

  it('is empty for an empty description', () => {
    expect(firstSentence('')).toBe('');
    expect(firstSentence('   ')).toBe('');
  });

  it('still cuts after a stray quote or bracket', () => {
    expect(firstSentence('Fits frames up to 5" across. Ships flat.')).toBe('Fits frames up to 5" across.');
    expect(firstSentence('Fails sometimes :( when busy. Retry later.')).toBe('Fails sometimes :( when busy.');
    expect(firstSentence('Opens `the tag. Then more.')).toBe('Opens `the tag.');
  });

  it('ends at a full stop before a new line', () => {
    expect(firstSentence('One line.\nAnother line.')).toBe('One line.');
  });
});

describe('saysMore', () => {
  it('is true only when the description runs past its first sentence', () => {
    expect(saysMore('One. Two.')).toBe(true);
    expect(saysMore('One.')).toBe(false);
    expect(saysMore('  One.  ')).toBe(false);
    expect(saysMore(null)).toBe(false);
    expect(saysMore('Fits 5" frames. Ships flat.')).toBe(true);
  });
});

describe('accessLine', () => {
  it('names what a record allows, in order, in a sentence case', () => {
    expect(accessLine({ read: true, create: true, update: false, delete: false })).toBe('Read, create');
    expect(accessLine({ read: false, create: false, update: true, delete: true })).toBe('Update, delete');
    expect(accessLine({ read: false, create: false, update: false, delete: false })).toBeNull();
  });
});

describe('connectLineFor', () => {
  const head = 'affinity = connect `@lf/affinity` using ';
  const two: Pick<AdapterDetail, 'use' | 'credentials'> = {
    use: { kind: 'connect', line: `${head}affinity_main`, placeholder: false },
    credentials: [
      { id: 'c1', name: 'affinity_main' },
      { id: 'c2', name: 'affinity_sandbox' },
    ],
  };

  it('splits the credential off the line so the page can make it a menu', () => {
    expect(connectLineFor(two, { name: 'affinity_main' })).toEqual({ kind: 'named', head, name: 'affinity_main', text: `${head}affinity_main` });
  });

  it('names the picked credential in place of the oldest', () => {
    expect(connectLineFor(two, { name: 'affinity_sandbox' })).toEqual({ kind: 'named', head, name: 'affinity_sandbox', text: `${head}affinity_sandbox` });
  });

  it('marks a placeholder line as missing its credential', () => {
    expect(connectLineFor({ use: { kind: 'connect', line: `${head}<credential>`, placeholder: true }, credentials: [] }, null)).toEqual({ kind: 'missing', head });
  });

  it('keeps the line whole for an adapter that names no credential', () => {
    expect(connectLineFor({ use: { kind: 'connect', line: 'web = connect `@lf/web`', placeholder: false }, credentials: null }, null)).toEqual({
      kind: 'plain',
      text: 'web = connect `@lf/web`',
    });
  });

  it('keeps a line written some other way whole', () => {
    expect(connectLineFor({ ...two, use: { kind: 'connect', line: 'something else', placeholder: false } }, { name: 'affinity_sandbox' })).toEqual({
      kind: 'plain',
      text: 'something else',
    });
  });

  it('has no line for an adapter that is listened to or not connected', () => {
    expect(connectLineFor({ use: { kind: 'listen' }, credentials: null }, null)).toBeNull();
    expect(connectLineFor({ use: { kind: 'none' }, credentials: null }, null)).toBeNull();
  });
});
