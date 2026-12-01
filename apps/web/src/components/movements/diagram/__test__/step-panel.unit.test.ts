import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { StepFacts } from 'diagram-view/view';
import { StepPanel } from 'diagram-view/step-panel';

const write = (id: string, message: string): StepFacts => ({
  id,
  kind: 'write',
  title: `Write Slack Messages ${id}`,
  lines: { start: 11, end: 11 },
  source: 'write dealflow-[:Messages]-> { … }',
  sets: [{ field: 'Message', value: message, mode: 'replace' }],
});
const steps = [write('Task_1', '"Please decide"'), write('Task_2', '"Declined"')];
const markup = (selected: string | null, list = steps) => renderToStaticMarkup(createElement(StepPanel, { steps: list, selected, onSelect: () => undefined }));

describe('StepPanel', () => {
  it('lists every step as a button when nothing is selected', () => {
    const html = markup(null);
    expect(html).toContain('This step');
    expect(html).toMatch(/<button[^>]*>.*Write Slack Messages Task_1/);
    expect(html).toMatch(/<button[^>]*>.*Write Slack Messages Task_2/);
  });

  it('shows the selected step’s own fields', () => {
    const html = markup('Task_1');
    expect(html).toContain('&quot;Please decide&quot;');
    expect(html).not.toContain('Declined');
    expect(html).toContain('All steps');
  });

  it('prints program text as text', () => {
    const html = markup('Task_1', [write('Task_1', '</script><img src=x onerror=alert(1)>')]);
    expect(html).toContain('&lt;/script&gt;&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('<img src=x');
  });
});
