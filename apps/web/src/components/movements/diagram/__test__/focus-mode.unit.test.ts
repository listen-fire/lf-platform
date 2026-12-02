import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { StepFacts } from 'diagram-view/view';
import { engageOverlay, ExpandButton, nextExpanded, StepCard, type KeyPress } from 'diagram-view/focus-mode';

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

/** A window stand-in: listeners are kept in a set so removal is observable. */
function fakePage(overflow = '') {
  const listeners = new Set<(event: KeyPress) => void>();
  const keys = {
    addEventListener: (_type: 'keydown', listener: (event: KeyPress) => void) => void listeners.add(listener),
    removeEventListener: (_type: 'keydown', listener: (event: KeyPress) => void) => void listeners.delete(listener),
  };
  const press = (key: string) => {
    for (const listener of [...listeners]) listener({ key, shiftKey: false, preventDefault: () => undefined });
  };
  return { env: { keys, body: { style: { overflow } } }, listeners, press };
}

describe('engageOverlay', () => {
  it('Esc leaves, other keys do not, and Tab goes to the focus handler', () => {
    const page = fakePage();
    const onEscape = jest.fn();
    const onTab = jest.fn();
    engageOverlay(page.env, { onEscape, onTab });
    page.press('a');
    expect(onEscape).not.toHaveBeenCalled();
    page.press('Tab');
    expect(onTab).toHaveBeenCalledTimes(1);
    page.press('Escape');
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it('locks the page scroll while engaged and restores what it found on exit', () => {
    const page = fakePage('auto');
    const detach = engageOverlay(page.env, { onEscape: () => undefined, onTab: () => undefined });
    expect(page.env.body.style.overflow).toBe('hidden');
    detach();
    expect(page.env.body.style.overflow).toBe('auto');
  });

  it('removes its key listener on exit, so Esc afterwards does nothing', () => {
    const page = fakePage();
    const onEscape = jest.fn();
    const detach = engageOverlay(page.env, { onEscape, onTab: () => undefined });
    expect(page.listeners.size).toBe(1);
    detach();
    expect(page.listeners.size).toBe(0);
    page.press('Escape');
    expect(onEscape).not.toHaveBeenCalled();
  });

  it('is undone the same way on unmount (the effect cleanup is the same function)', () => {
    const page = fakePage('');
    const detach = engageOverlay(page.env, { onEscape: () => undefined, onTab: () => undefined });
    detach();
    detach();
    expect(page.listeners.size).toBe(0);
    expect(page.env.body.style.overflow).toBe('');
  });
});
