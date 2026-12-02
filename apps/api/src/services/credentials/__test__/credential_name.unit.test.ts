import { importableNameFrom, isImportableName } from '../credential_name';

describe('credential names a program can import', () => {
  it('holds a name to lower case: a letter, then letters, digits or underscores', () => {
    expect(isImportableName('pipeline_sheets')).toBe(true);
    expect(isImportableName('Google Drive')).toBe(false);
    expect(isImportableName('Gmail')).toBe(false);
    expect(isImportableName('2nd_mailbox')).toBe(false);
  });

  it('makes an importable name from the words a person reads', () => {
    expect(importableNameFrom('Google Drive')).toBe('google_drive');
    expect(importableNameFrom('Listen-Fire Valuations')).toBe('listen_fire_valuations');
    expect(importableNameFrom('MCP server')).toBe('mcp_server');
    expect(importableNameFrom('Café CRM')).toBe('cafe_crm');
    expect(importableNameFrom('3D Prints')).toBe('credential_3d_prints');
    expect(importableNameFrom('---')).toBe('credential');
    for (const words of ['Google Drive', '3D Prints', '---', 'acme_crm']) {
      expect(isImportableName(importableNameFrom(words))).toBe(true);
    }
  });
});
