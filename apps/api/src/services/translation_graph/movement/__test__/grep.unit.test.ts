import { grepAutomations } from '../grep';

const PRINCIPAL = { teamId: 'team-1' };
const READABLE = new Set(['mine']);

jest.mock('principal', () => ({ ...jest.requireActual('principal'), currentPrincipal: () => PRINCIPAL }));
jest.mock('../../../access/decide', () => ({
  readableIds: async (_principal: unknown, options: { thing: string; teamIds: string[] }) => {
    expect(options).toEqual({ thing: 'automation', teamIds: ['team-1'] });
    return READABLE;
  },
}));
jest.mock('../store', () => ({
  listMovementRows: async () => [
    { id: 'mine', name: 'Invoices', source: 'import stripe\nwhen Charge.created\n  notify Stripe' },
    { id: 'theirs', name: 'Payroll', source: 'import stripe\nsecret stripe key' },
  ],
}));

describe('grepAutomations', () => {
  it('shows a reader the matches in an automation they may read and none in one they may not', async () => {
    const result = await grepAutomations({ pattern: 'stripe', teamIds: ['team-1'] });
    if ('error' in result) throw new Error(result.error);
    expect(result.matches.map((m) => [m.id, m.line, m.text])).toEqual([['mine', 1, 'import stripe']]);
  });

  it('matches without regard to case when asked, and is case sensitive otherwise', async () => {
    const loose = await grepAutomations({ pattern: 'STRIPE', teamIds: ['team-1'], caseSensitive: false });
    const strict = await grepAutomations({ pattern: 'STRIPE', teamIds: ['team-1'] });
    expect('matches' in loose && loose.matches.map((m) => m.line)).toEqual([1, 3]);
    expect('matches' in strict && strict.matches).toEqual([]);
  });

  it('stops at the limit and says it was cut', async () => {
    const result = await grepAutomations({ pattern: 'stripe', teamIds: ['team-1'], caseSensitive: false, limit: 1 });
    expect(result).toMatchObject({ truncated: true });
    expect('matches' in result && result.matches).toHaveLength(1);
  });

  it('refuses an invalid regular expression by saying why', async () => {
    const result = await grepAutomations({ pattern: '(', isRegex: true, teamIds: ['team-1'] });
    expect('error' in result && result.error).toContain('is not a valid regular expression');
  });
});
