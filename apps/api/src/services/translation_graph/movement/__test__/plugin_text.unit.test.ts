// A team plugin as a program and the checker write it.

import { pluginAlias, pluginArgTypeText, pluginImportLine, pluginOutputText } from '../plugin_text';

describe('pluginAlias and pluginImportLine', () => {
  it.each([
    ['@lf/web', 'web'],
    ['@acme/words', 'words'],
    ['@acme/fast-words.v2', 'fast_words_v2'],
  ])('%s is imported as %s', (tag, alias) => {
    expect(pluginAlias(tag)).toBe(alias);
    expect(pluginImportLine(tag)).toBe(`import { \`${tag}\` as ${alias} } from plugins`);
  });
});

describe('pluginArgTypeText', () => {
  it.each([
    [undefined, '?'],
    ['text', 'text'],
    ['absent', 'null'],
    [{ kind: 'list', of: 'text' }, 'text[]'],
    [{ kind: 'list', of: { kind: 'maybeAbsent', of: 'number' } }, '(number | null)[]'],
    [{ kind: 'tuple', of: ['text', null] }, '[text, ?]'],
    [{ kind: 'dict', of: 'json' }, 'dict(json)'],
    [{ kind: 'enum', options: ['a', 'b'] }, '"a" | "b"'],
    [{ kind: 'enum', options: ['a'], open: {} }, '"a" | …'],
    [{ kind: 'owned', name: 'CronSchedule', owner: 'cron' }, 'CronSchedule'],
    [{ kind: 'branded', of: 'text', brands: ['b', 'a', 'b'] }, 'text & Brand<"a"> & Brand<"b">'],
    [{ kind: 'union', of: ['text', 'number', 'absent', 'text'] }, 'text | number | null'],
    [{ kind: 'record', position: { kind: 'position', position: 'Company' } }, 'Company'],
  ] as const)('%j is written %s', (type, text) => {
    expect(pluginArgTypeText(type as Parameters<typeof pluginArgTypeText>[0])).toBe(text);
  });
});

describe('pluginOutputText', () => {
  it('says nothing for a plugin that declares no output', () => {
    expect(pluginOutputText(undefined)).toBeNull();
  });

  it('writes a value, a record and a list of records', () => {
    expect(pluginOutputText({ kind: 'value', type: 'boolean' })).toBe('boolean');
    expect(pluginOutputText({ kind: 'record', fields: { name: 'text', age: { kind: 'maybeAbsent', of: 'number' } } })).toBe('{ name: text, age?: number }');
    expect(pluginOutputText({ kind: 'record', maybeAbsent: true, fields: { url: 'text' } })).toBe('{ url: text } | null');
    expect(pluginOutputText({ kind: 'records', fields: { url: 'text' } })).toBe('{ url: text }[]');
  });
});
