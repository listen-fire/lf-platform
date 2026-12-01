// The text of each file a run's trace names. The trace names a file by its
// text (`sha256:` and the hex digest of its UTF-8 bytes), so the text is found
// in the two stores that never change a text once written: the library texts
// a park pinned, and the saved versions of every file. A library's text is
// shown only to a viewer who may read that library: the run's automation
// grants its runs, not its imports.

import { createHash } from 'node:crypto';

import { getAutomationsQb } from '../../lib/kysely';
import { librarySourceKeyOf } from '../movement_engine/run_host_store';

export interface RunFile {
  /** `sha256:` and the hex digest of its text */
  file: string;
  /** The import path it was linked at; null for the automation itself. */
  path: string | null;
  name: string;
  /** The saved version with this text, newest before the run started. */
  version: number | null;
  text: string | null;
  /** Why there is no text: no store holds it, or the viewer may not read it. */
  withheld: 'missing' | 'no_access' | null;
}

const HASH_PREFIX = 'sha256:';

/** Whether `text` is the text the trace's file name says. */
export function isTextOf(file: string, text: string): boolean {
  return file === `${HASH_PREFIX}${createHash('sha256').update(text, 'utf8').digest('hex')}`;
}

export async function fileTexts(input: {
  teamId: string;
  automationName: string;
  startedAt: Date;
  files: Array<{ file: string; path: string | null }>;
  canRead(automationId: string): Promise<boolean>;
}): Promise<RunFile[]> {
  const hashes = input.files.filter((f) => f.file.startsWith(HASH_PREFIX)).map((f) => f.file);
  const keys = hashes.map((hash) => librarySourceKeyOf(input.teamId, hash));
  const [first] = keys;
  if (first === undefined) return input.files.map((f) => missing(f, input.automationName));
  const [pinned, versions] = await Promise.all([
    getAutomationsQb(['park_library_source'])
      .selectFrom('park_library_source')
      .where('team_id', '=', first.team_id)
      .where('hash', 'in', keys.map((key) => key.hash))
      .select(['hash', 'source'])
      .execute(),
    getAutomationsQb(['movement_version'])
      .selectFrom('movement_version')
      .where('team_id', '=', input.teamId)
      .where(
        'content_hash',
        'in',
        hashes.map((hash) => hash.slice(HASH_PREFIX.length)),
      )
      .orderBy('created_at', 'desc')
      .select(['content_hash', 'movement_id', 'version_number', 'source', 'created_at'])
      .execute(),
  ]);
  const pinnedText = new Map<string, string>(pinned.map((row) => [row.hash, row.source]));
  const out: RunFile[] = [];
  for (const f of input.files) {
    const saved = versions.filter((v) => `${HASH_PREFIX}${v.content_hash}` === f.file);
    const ran = saved.find((v) => v.created_at <= input.startedAt) ?? saved[0];
    const text = pinnedText.get(f.file) ?? ran?.source ?? null;
    const name = f.path ?? input.automationName;
    const version = ran?.version_number ?? null;
    if (text === null || !isTextOf(f.file, text)) {
      out.push(missing(f, input.automationName));
      continue;
    }
    if (f.path !== null) {
      // A library is read on its own automation; one that is gone (its versions
      // go with it) has no one to ask, so its text is not kept.
      const owners = [...new Set(saved.map((v) => v.movement_id))];
      if (owners.length === 0) {
        out.push(missing(f, input.automationName));
        continue;
      }
      if (!(await anyReadable(owners, input.canRead))) {
        out.push({ file: f.file, path: f.path, name, version, text: null, withheld: 'no_access' });
        continue;
      }
    }
    out.push({ file: f.file, path: f.path, name, version, text, withheld: null });
  }
  return out;
}

async function anyReadable(ids: string[], canRead: (id: string) => Promise<boolean>): Promise<boolean> {
  for (const id of ids) if (await canRead(id)) return true;
  return false;
}

function missing(f: { file: string; path: string | null }, automationName: string): RunFile {
  return { file: f.file, path: f.path, name: f.path ?? automationName, version: null, text: null, withheld: 'missing' };
}
