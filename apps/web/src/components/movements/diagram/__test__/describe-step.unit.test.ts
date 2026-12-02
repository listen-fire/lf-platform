import type { StepFacts } from 'diagram-view/view';
import { describeStep } from 'diagram-view/describe-step';

const base: StepFacts = { id: 'T1', kind: 'write', title: 'Write Attio Companies', lines: { start: 12, end: 12 }, source: 'write crm-[:Companies]-> { … }' };

describe('describeStep', () => {
  it('puts a write’s field lines in words, each mode as a note', () => {
    const sheet = describeStep({
      ...base,
      sets: [
        { field: 'Name', value: 'company.name', mode: 'replace' },
        { field: 'Sector', value: 'about.description', mode: 'fill' },
        { field: 'Tags', value: "['x']", mode: 'append' },
        { field: 'Seen', value: "['y']", mode: 'append-missing' },
        { field: '...e', value: 'e', mode: 'replace', from: 'e' },
      ],
    });
    expect(sheet.badge).toBe('Write');
    expect(sheet.rowsTitle).toBe('Sets');
    expect(sheet.rows).toEqual([
      { label: 'Name', value: 'company.name' },
      { label: 'Sector', value: 'about.description', note: 'only if empty' },
      { label: 'Tags', value: "['x']", note: 'added' },
      { label: 'Seen', value: "['y']", note: 'added if missing' },
      { label: '...e', value: 'every field of e' },
    ]);
    expect(sheet.source).toBeUndefined();
  });

  it('says where the step is written', () => {
    expect(describeStep(base).where).toBe('line 12');
    expect(describeStep({ ...base, lines: { start: 12, end: 18 } }).where).toBe('lines 12–18');
  });

  it('names the file a step was written in beside its lines', () => {
    expect(describeStep({ ...base, file: 'lib/deals' }).where).toBe('line 12 in lib/deals');
    expect(describeStep({ ...base, file: 'lib/deals', lines: { start: 12, end: 18 } }).where).toBe('lines 12–18 in lib/deals');
  });

  it('lists what a step was built from, each name with its statement', () => {
    const uses = [{ name: 'lines', source: 'lines = map(items, (i) => "${i.name}")' }];
    const sheet = describeStep({ ...base, sets: [{ field: 'Body', value: 'lines', mode: 'replace' }], uses });
    expect(sheet.builtFrom).toEqual([{ label: 'lines', source: uses[0]?.source }]);
    expect(sheet.rowsTitle).toBe('Sets');
    expect(describeStep(base).builtFrom).toBeUndefined();
    expect(describeStep({ ...base, uses: [] }).builtFrom).toBeUndefined();
  });

  it('names the systems a value was read from after its name', () => {
    const source = 'lines = map(signals, (s) => s.title)';
    const labels = (from?: string[]) =>
      describeStep({ ...base, uses: [{ name: 'lines', source, ...(from === undefined ? {} : { from }) }] }).builtFrom?.map((use) => use.label);
    expect(labels(['Evertrace Signals'])).toEqual(['lines, from Evertrace Signals']);
    expect(labels(['Evertrace Signals', 'Attio People'])).toEqual(['lines, from Evertrace Signals and Attio People']);
    expect(labels(['Evertrace Signals', 'Attio People', 'Gmail'])).toEqual(['lines, from Evertrace Signals, Attio People and Gmail']);
    expect(labels([])).toEqual(['lines']);
    expect(labels()).toEqual(['lines']);
  });

  it('lists what an extraction asks the AI for', () => {
    const sheet = describeStep({ ...base, kind: 'ai', extracts: [{ field: 'name', type: 'text' }] });
    expect(sheet).toMatchObject({ badge: 'AI', rowsTitle: 'Asks the AI for', rows: [{ label: 'name', value: 'text' }] });
  });

  it('lists a decision’s branches', () => {
    const sheet = describeStep({ ...base, kind: 'decision', branches: ['company == null', 'x > 1'] });
    expect(sheet).toMatchObject({ badge: 'Decision', rowsTitle: 'Branches', rows: [{ label: 'if', value: 'company == null' }, { label: 'else if', value: 'x > 1' }] });
  });

  it('shows the statement for a step with nothing else to list', () => {
    const sheet = describeStep({ ...base, kind: 'read', title: 'Read Slack Channels' });
    expect(sheet.rows).toEqual([]);
    expect(sheet.source).toBe(base.source);
  });
});
