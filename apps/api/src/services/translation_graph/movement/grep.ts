/**
 * Search across a team's automations for the lines that hold a snippet.
 *
 * Only automations the caller may read are searched: the read list is applied
 * here, so every surface that greps (the REST route, the in-app search) shows
 * the same lines to the same person.
 */

import { currentPrincipal } from 'principal';

import { readableIds } from '../../access/decide';
import { listMovementRows } from './store';

export const GREP_MAX_MATCHES = 200;

export interface GrepMatch {
  id: string;
  name: string;
  teamId: string;
  line: number;
  text: string;
  before: string[];
  after: string[];
}

export type GrepResult = { matches: GrepMatch[]; truncated: boolean } | { error: string };

export async function grepAutomations(options: {
  pattern: string;
  teamIds: readonly string[];
  isRegex?: boolean;
  /** Literal and regular expression patterns alike; on by default, as the REST route has always been. */
  caseSensitive?: boolean;
  contextLines?: number;
  limit?: number;
}): Promise<GrepResult> {
  const caseSensitive = options.caseSensitive ?? true;
  let matches: (line: string) => boolean;
  if (options.isRegex) {
    let re: RegExp;
    try {
      re = new RegExp(options.pattern, caseSensitive ? '' : 'i');
    } catch (err) {
      return { error: `"${options.pattern}" is not a valid regular expression: ${(err as Error).message}` };
    }
    matches = (line) => re.test(line);
  } else if (caseSensitive) {
    matches = (line) => line.includes(options.pattern);
  } else {
    const needle = options.pattern.toLowerCase();
    matches = (line) => line.toLowerCase().includes(needle);
  }

  const contextLines = options.contextLines ?? 0;
  const limit = options.limit ?? GREP_MAX_MATCHES;
  const principal = currentPrincipal();
  const results: GrepMatch[] = [];
  let truncated = false;

  teamLoop: for (const teamId of options.teamIds) {
    const readable = await readableIds(principal, { thing: 'automation', teamIds: [teamId] });
    for (const row of await listMovementRows(teamId)) {
      if (!readable.has(row.id)) continue;
      const lines = row.source.split('\n');
      for (let i = 0; i < lines.length; i++) {
        if (!matches(lines[i])) continue;
        if (results.length >= limit) {
          truncated = true;
          break teamLoop;
        }
        results.push({
          id: row.id,
          name: row.name,
          teamId,
          line: i + 1,
          text: lines[i],
          before: lines.slice(Math.max(0, i - contextLines), i),
          after: lines.slice(i + 1, i + 1 + contextLines),
        });
      }
    }
  }

  return { matches: results, truncated };
}
