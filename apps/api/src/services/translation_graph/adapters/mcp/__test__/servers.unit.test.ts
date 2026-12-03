// How an MCP server is told apart from another: its address, named without
// the query string (which can carry a key), and the slug a page opens it by.

import { mcpServerAddress, mcpServerIdOfSlug, mcpServerName, mcpServerSlug } from '../servers';

describe('MCP server addresses', () => {
  it('drops the query string and fragment, and normalizes the host', () => {
    expect(mcpServerAddress('https://mcp.example.com/mcp?key=abc')).toBe('https://mcp.example.com/mcp');
    expect(mcpServerAddress('https://MCP.Example.com:443/mcp#x')).toBe('https://mcp.example.com/mcp');
    expect(mcpServerAddress('https://mcp.example.com/mcp/')).toBe('https://mcp.example.com/mcp');
    expect(mcpServerAddress('https://mcp.example.com/other')).not.toBe(mcpServerAddress('https://mcp.example.com/mcp'));
    expect(mcpServerAddress('not a url')).toBeNull();
  });

  it('keeps no user info, and keeps a port that is not the default', () => {
    expect(mcpServerAddress('https://user:secret@mcp.example.com/mcp')).toBe('https://mcp.example.com/mcp');
    expect(mcpServerAddress('https://mcp.example.com:8443/mcp')).toBe('https://mcp.example.com:8443/mcp');
    expect(mcpServerAddress('ftp://mcp.example.com/mcp')).toBeNull();
  });

  it('names a server by host and path', () => {
    expect(mcpServerName('https://mcp.example.com/mcp')).toBe('mcp.example.com/mcp');
    expect(mcpServerName('https://mcp.example.com/')).toBe('mcp.example.com');
  });

  it('round-trips a slug and refuses anything else', () => {
    const id = '0f8c2a3e-1b7d-4c55-9a0e-2d6f4b8c1a90';
    expect(mcpServerIdOfSlug(mcpServerSlug(id))).toBe(id);
    expect(mcpServerIdOfSlug('attio')).toBeNull();
    expect(mcpServerIdOfSlug('mcp:not-a-uuid')).toBeNull();
  });
});
