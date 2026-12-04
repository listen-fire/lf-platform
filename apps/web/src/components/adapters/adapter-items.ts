import type { RouterOutputs } from '@/lib/trpc';

export type AdapterListItem = RouterOutputs['views']['adapters']['list']['items'][number];
export type AdapterDetail = NonNullable<RouterOutputs['views']['adapters']['get']>;
export type AdapterKind = AdapterListItem['kind'];

export function adapterMatches(item: AdapterListItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === '') return true;
  return [item.name, item.slug, item.description].some((text) => text.toLowerCase().includes(needle));
}

/** Bundled and team items in one order, by name with case folded. */
export function sortedAdapters(items: AdapterListItem[]): AdapterListItem[] {
  return [...items].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.slug.localeCompare(b.slug));
}

/** A malformed address stays as written: no adapter has that slug, so the pane answers "Not found". */
export function slugFromAddress(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** The list's two groups: what ships with Listen-Fire, and what the team installed (servers and MCP servers). */
export function groupedAdapters(items: AdapterListItem[]): { builtIn: AdapterListItem[]; team: AdapterListItem[] } {
  const sorted = sortedAdapters(items);
  return { builtIn: sorted.filter((i) => i.kind === 'built-in'), team: sorted.filter((i) => i.kind !== 'built-in') };
}

export function kindTag(kind: AdapterKind): string | null {
  switch (kind) {
    case 'built-in':
      return null;
    case 'server':
      return 'Server';
    case 'mcp':
      return 'MCP';
    default: {
      const unreachable: never = kind;
      return unreachable;
    }
  }
}

function addedDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** The header's tag beside the name: "Built in", or the kind and who added it when. */
export function addedLine(detail: Pick<AdapterDetail, 'kind' | 'added'>): string {
  const { kind, added } = detail;
  if (kind === 'built-in') return 'Built in';
  const what = kind === 'mcp' ? 'MCP server' : 'Listen-Fire server';
  if (added === null) return what;
  return `${what} · added ${added.by === null ? '' : `by ${added.by} `}on ${addedDate(added.on)}`;
}

export function mcpRemainingNote(count: number): string {
  return count === 1 ? '1 credential still uses it' : `${count} credentials still use it`;
}

/** What "Add credential" starts with: an MCP server's stored address, so the person types only their token. */
export function credentialPrefill(detail: Pick<AdapterDetail, 'kind' | 'mcp'>): Record<string, string> | undefined {
  return detail.kind === 'mcp' && detail.mcp !== null ? { url: detail.mcp.address } : undefined;
}

export type AdapterDescription = NonNullable<RouterOutputs['views']['adapters']['describe']>;

/** The live read beside the fixed detail. Null: not asked (the entry cannot be read). */
export type DescriptionState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; value: AdapterDescription }
  | null;

/** The credential the live sections read through: the one picked if the reader may still use it, else the oldest. */
export function pickedCredential(credentials: AdapterDetail['credentials'], pickedId: string | null): { id: string; name: string } | null {
  if (credentials === null || credentials.length === 0) return null;
  return credentials.find((credential) => credential.id === pickedId) ?? credentials[0] ?? null;
}

/**
 * The connect line in its parts, since the credential it names is a control
 * on the page rather than text. `plain`: the adapter names no credential.
 * `named`: `head` ends in "using ", and `text` is the whole line to copy.
 * `missing`: no credential yet, so there is nothing a program could copy.
 */
export type ConnectLine =
  | { kind: 'plain'; text: string }
  | { kind: 'named'; head: string; name: string; text: string }
  | { kind: 'missing'; head: string };

const PLACEHOLDER = '<credential>';

/**
 * The connect line as the reader would write it with the picked credential.
 * The server writes it with the oldest credential, or a placeholder when
 * there is none, so the page finds that name at the end and puts the picked
 * one in its place. A line written some other way stays as it is.
 */
export function connectLineFor(detail: Pick<AdapterDetail, 'use' | 'credentials'>, picked: { name: string } | null): ConnectLine | null {
  if (detail.use.kind !== 'connect') return null;
  const { line, placeholder } = detail.use;
  const plain: ConnectLine = { kind: 'plain', text: line };
  if (detail.credentials === null) return plain;
  if (placeholder) {
    const suffix = ` using ${PLACEHOLDER}`;
    return line.endsWith(suffix) ? { kind: 'missing', head: line.slice(0, line.length - PLACEHOLDER.length) } : plain;
  }
  const oldest = detail.credentials[0];
  if (oldest === undefined || !line.endsWith(` using ${oldest.name}`)) return plain;
  const head = line.slice(0, line.length - oldest.name.length);
  const name = picked?.name ?? oldest.name;
  return { kind: 'named', head, name, text: `${head}${name}` };
}

const SENTENCE_END = /^\s+\p{Lu}/u;

/**
 * Where the first sentence ends (one past its mark), or null. With `nesting`,
 * marks inside parentheses, double quotes or backticks don't count;
 * `balanced` says whether every one of those closed again.
 */
function sentenceEnd(text: string, nesting: boolean): { end: number | null; balanced: boolean } {
  let parens = 0;
  let quoted = false;
  let curly = 0;
  let code = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (code) {
      if (ch === '`') code = false;
      continue;
    }
    switch (ch) {
      case '`':
        code = nesting;
        break;
      case '"':
        quoted = nesting && !quoted;
        break;
      case '\u201c':
        if (nesting) curly++;
        break;
      case '\u201d':
        curly = Math.max(0, curly - 1);
        break;
      case '(':
        if (nesting) parens++;
        break;
      case ')':
        parens = Math.max(0, parens - 1);
        break;
      case '.':
      case '?':
      case '!': {
        if (parens > 0 || quoted || curly > 0) break;
        const rest = text.slice(i + 1);
        if (rest === '' || SENTENCE_END.test(rest)) return { end: i + 1, balanced: true };
        break;
      }
      default:
        break;
    }
  }
  return { end: null, balanced: parens === 0 && !quoted && curly === 0 && !code };
}

/**
 * A description's first sentence, for a reader scanning the page: up to the
 * first full stop, question or exclamation mark that ends the text or is
 * followed by a space and a capital. Marks inside parentheses, double quotes
 * or backticks don't end it, since module descriptions quote addresses and
 * code. With no such mark, the whole text.
 */
export function firstSentence(text: string): string {
  const trimmed = text.trim();
  const nested = sentenceEnd(trimmed, true);
  // A stray quote or bracket (5" for inches, a ":(") would otherwise hide every end after it.
  const end = nested.end ?? (nested.balanced ? null : sentenceEnd(trimmed, false).end);
  return end === null ? trimmed : trimmed.slice(0, end);
}

/** Whether a description says more than its first sentence, so the page offers the rest. */
export function saysMore(text: string | null): boolean {
  return text !== null && text.trim() !== firstSentence(text);
}

type OfferedRecord = Extract<AdapterDescription, { state: 'catalog' }>['records'][number];

const ACCESS = ['read', 'create', 'update', 'delete'] as const;

/** A record's row says what it allows, in a sentence's case: "Read, create". */
export function accessLine(record: Pick<OfferedRecord, (typeof ACCESS)[number]>): string | null {
  const allowed = ACCESS.filter((access) => record[access]).join(', ');
  return allowed === '' ? null : allowed.charAt(0).toUpperCase() + allowed.slice(1);
}
