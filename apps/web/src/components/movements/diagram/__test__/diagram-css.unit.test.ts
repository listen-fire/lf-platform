import { readFileSync } from 'fs';
import path from 'path';

const css = readFileSync(path.resolve(__dirname, '../../../../../../../packages/diagram-view/diagram.css'), 'utf8');

/** Each rule as its selector and body, outside any at-rule's own braces. */
function rules(text: string): Array<{ selector: string; body: string }> {
  return [...text.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({ selector: (match[1] ?? '').trim(), body: match[2] ?? '' }));
}

describe('the diagram stylesheet', () => {
  it('lays out by the width the diagram has', () => {
    expect(css).toContain('container: diagram / inline-size');
    const narrow = css.match(/@container diagram \(max-width: 759px\) \{([\s\S]*?)\n\}/);
    expect(narrow?.[1]).toMatch(/\.lf-diagram__body \{ grid-template-columns: minmax\(0, 1fr\); \}/);
  });

  it('takes touch gestures on the canvas', () => {
    const canvas = rules(css).find((rule) => rule.selector === '.lf-diagram__canvas');
    expect(canvas?.body).toContain('touch-action: none');
  });

  it('never hides the bpmn.io watermark', () => {
    for (const rule of rules(css).filter((rule) => rule.selector.includes('bjs-powered-by'))) {
      expect(rule.body).not.toMatch(/display:\s*none|visibility:\s*hidden|opacity:\s*0(?![.\d])|width:\s*0(?![.\d])/);
    }
  });

  it('carries the light palette as custom properties', () => {
    for (const colour of ['#ffffff', '#f6f7f9', '#e4e7ee', '#d3d8e2', '#0b0d12', '#5b6275', '#8b92a5', '#a1b65b', '#4d7c0f', '#eef3dc', '#dc2626', '#fff5f5']) {
      expect(css).toMatch(new RegExp(`--dg-[a-z-]+: ${colour};`));
    }
  });
});
