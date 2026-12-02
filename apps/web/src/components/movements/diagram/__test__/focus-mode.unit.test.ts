import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { StepFacts } from 'diagram-view/view';
import { ExpandButton, nextExpanded, StepCard } from 'diagram-view/focus-mode';

const write = (id: string, message: string): StepFacts => ({
  id,
  kind: 'write',
  title: `Write Slack Messages ${id}`,
  lines: { start: 11, end: 11 },
  source: 'write dealflow-[:Messages]-> { … }',
  sets: [{ field: 'Message', value: message, mode: 'replace' }],
});
const steps = [write('Task_1', '"Please decide"'), write('Task_2', '"Declined"')];
const card = (selected: string | null) => renderToStaticMarkup(createElement(StepCard, { steps, selected, onClose: () => undefined }));
const button = (expanded: boolean) => renderToStaticMarkup(createElement(ExpandButton, { expanded, onToggle: () => undefined }));

describe('focus mode state', () => {
  it('the button enters from the normal layout and exits from the expanded one', () => {
    expect(nextExpanded(false, 'toggle')).toBe(true);
    expect(nextExpanded(true, 'toggle')).toBe(false);
  });

  it('Esc exits, and does nothing in the normal layout', () => {
    expect(nextExpanded(true, 'escape')).toBe(false);
    expect(nextExpanded(false, 'escape')).toBe(false);
  });
});

describe('ExpandButton', () => {
  it('offers Expand with a label, then Exit', () => {
    expect(button(false)).toMatch(/aria-label="Expand diagram[^"]*"[^>]*>Expand</);
    expect(button(true)).toMatch(/aria-label="Exit[^"]*"[^>]*>Exit</);
  });
});

describe('StepCard', () => {
  it('shows the selected step’s facts, without the panel’s "All steps" link', () => {
    const html = card('Task_1');
    expect(html).toContain('&quot;Please decide&quot;');
    expect(html).not.toContain('Declined');
    expect(html).not.toContain('All steps');
    expect(html).toContain('aria-label="Close step details"');
  });

  it('is hidden with no selection, or a selection that is not a step', () => {
    expect(card(null)).toBe('');
    expect(card('Gateway_9')).toBe('');
  });
});
