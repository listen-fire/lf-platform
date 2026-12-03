import { sourceUses } from '../used_by';

describe('which automations use an adapter', () => {
  it('finds a built-in connected by its package', () =>
    expect(sourceUses('crm = connect `@lf/affinity` using aff\n', { kind: 'adapter', adapterType: 'affinity' })).toBe(true));
  it('finds a team module connected by #', () =>
    expect(sourceUses('acme = connect #acme_crm\n', { kind: 'adapter', adapterType: 'acme_crm' })).toBe(true));
  it('finds an MCP server by its credential names', () => {
    expect(sourceUses('t = connect `@lf/mcp` using linear\n', { kind: 'mcp', credentialNames: ['linear'] })).toBe(true);
    expect(sourceUses('t = connect `@lf/mcp` using crm\n', { kind: 'mcp', credentialNames: ['linear'] })).toBe(false);
  });
  it('does not count another adapter', () =>
    expect(sourceUses('crm = connect `@lf/attio` using a\n', { kind: 'adapter', adapterType: 'affinity' })).toBe(false));
});
