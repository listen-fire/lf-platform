import fs from 'node:fs';
import path from 'node:path';

const BANNED = ['truncate', 'line-clamp', 'text-ellipsis', 'whitespace-nowrap', 'overflow-hidden'];
const read = (relative: string) => fs.readFileSync(path.resolve(__dirname, '../..', relative), 'utf8');

function between(source: string, from: string, to: string): string {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  if (start === -1 || end === -1) throw new Error(`could not find ${from} .. ${to}`);
  return source.slice(start, end);
}

it('the listener line never cuts a condition, and wraps it', () => {
  const line = read('components/listen/listener-line.tsx');
  for (const banned of BANNED) expect(line).not.toContain(banned);
  expect(line).toContain('break-words');
});

it('the listener card heading never cuts what the listener says', () => {
  const heading = between(read('components/movements/listeners-panel.tsx'), 'function ListenerCard', 'props.stoppedBecause &&');
  for (const banned of BANNED) expect(heading).not.toContain(banned);
});
