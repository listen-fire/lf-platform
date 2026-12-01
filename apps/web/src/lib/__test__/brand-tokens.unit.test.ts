import config from '../../../tailwind.config';

const extend = config.theme?.extend as { colors: Record<string, any>; fontFamily: Record<string, string[]> };

it('the gray ramp carries the light palette by role', () => {
  expect(extend.colors.gray).toMatchObject({
    50: '#f6f7f9', 100: '#e4e7ee', 200: '#d3d8e2', 400: '#8b92a5', 500: '#5b6275', 900: '#0b0d12',
  });
});
it('the semantic tokens carry the design table', () => {
  expect(extend.colors.accent).toEqual({ DEFAULT: '#a1b65b', ink: '#4d7c0f', wash: '#eef3dc' });
  expect(extend.colors.ok).toEqual({ DEFAULT: '#0f766e', wash: '#e6f6f3' });
  expect(extend.colors.bad).toMatchObject({ DEFAULT: '#dc2626', wash: '#fff5f5' });
  expect(extend.colors.ink).toBe('#0b0d12');
  expect(extend.colors.panel).toBe('#f6f7f9');
});
it('primary text colour is the accent ink, primary 400 the accent fill', () => {
  expect(extend.colors.primary.DEFAULT).toBe('#4d7c0f');
  expect(extend.colors.primary[400]).toBe('#a1b65b');
});
it('font stacks lead with the brand faces', () => {
  expect(extend.fontFamily.sans[0]).toBe('"Inter Variable"');
  expect(extend.fontFamily.display[0]).toBe('"Overpass Variable"');
  expect(extend.fontFamily.mono[0]).toBe('"JetBrains Mono"');
});
