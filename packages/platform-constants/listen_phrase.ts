// A listener, in words: the system it listens on, a phrase for what it hears,
// and its condition exactly as written. One pure function so every surface
// that shows a listener (the automation's listeners, Home) says the same thing,
// and no surface summarises a condition or drops text it cannot read.

export const SYSTEM_LABELS: Record<string, string> = {
  gmail: 'Gmail',
  slack: 'Slack',
  email: 'email',
  affinity: 'Affinity',
  attio: 'Attio',
  airtable: 'Airtable',
};

export function systemLabel(system: string): string {
  const known = SYSTEM_LABELS[system];
  if (known !== undefined) return known;
  return system.length === 0 ? system : system[0]!.toUpperCase() + system.slice(1);
}

export interface ListenDescription {
  system: string | null;
  phrase: string;
  condition: string | null;
}

const IDENTIFIER = /[A-Za-z0-9_]/;

/** Move past a quoted or backticked run starting at `at`; returns the index after its close. */
function skipQuoted(text: string, at: number): number {
  const quote = text[at]!;
  let i = at + 1;
  while (i < text.length && text[i] !== quote) i += text[i] === '\\' ? 2 : 1;
  return i + 1;
}

/** The text inside each `-[ ... ]->` hop of an address; null when one does not close. */
function hopsOf(address: string): string[] | null {
  const hops: string[] = [];
  let i = 0;
  while (i < address.length) {
    if (address[i] === '-' && address[i + 1] === '[') {
      let depth = 1;
      let j = i + 2;
      while (j < address.length && depth > 0) {
        const c = address[j]!;
        if (c === '"' || c === '`') j = skipQuoted(address, j);
        else {
          if (c === '[') depth += 1;
          else if (c === ']') depth -= 1;
          j += 1;
        }
      }
      if (depth > 0 || address.slice(j, j + 2) !== '->') return null;
      hops.push(address.slice(i + 2, j - 1));
      i = j + 2;
    } else i += 1;
  }
  return hops.length === 0 ? null : hops;
}

/** Where the hop's `where` keyword begins, outside quotes, brackets and parentheses. */
function whereAt(hop: string): number {
  let depth = 0;
  for (let i = 0; i < hop.length; ) {
    const c = hop[i]!;
    if (c === '"' || c === '`') {
      i = skipQuoted(hop, i);
      continue;
    }
    if (c === '[' || c === '(') depth += 1;
    else if (c === ']' || c === ')') depth -= 1;
    else if (
      depth === 0 &&
      hop.slice(i, i + 5).toLowerCase() === 'where' &&
      (i === 0 || !IDENTIFIER.test(hop[i - 1]!)) &&
      (i + 5 >= hop.length || !IDENTIFIER.test(hop[i + 5]!))
    ) {
      return i;
    }
    i += 1;
  }
  return -1;
}

function splitHop(hop: string): { edge: string; condition: string | null } {
  const at = whereAt(hop);
  const head = (at === -1 ? hop : hop.slice(0, at)).trim();
  const condition = at === -1 ? '' : hop.slice(at + 5).trim();
  const colon = head.indexOf(':');
  return { edge: (colon === -1 ? head : head.slice(colon + 1)).replace(/`/g, '').trim(), condition: condition === '' ? null : condition };
}

function edgeWords(edge: string): string {
  const words = edge.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_\s]+/g, ' ').trim().toLowerCase();
  return words === '' ? 'events' : words;
}

const WEEKDAY_NAMES: Record<string, string> = { '1': 'Monday', MON: 'Monday' };

function cronWords(schedule: string): string | null {
  const parts = schedule.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts as [string, string, string, string, string];
  if (dayOfMonth !== '*' || month !== '*') return null;
  const every = /^\*\/(\d+)$/.exec(minute);
  if (every !== null && hour === '*' && dayOfWeek === '*') return every[1] === '1' ? 'Every minute' : `Every ${every[1]} minutes`;
  if (minute === '0' && hour === '*' && dayOfWeek === '*') return 'Every hour';
  if (!/^\d{1,2}$/.test(minute) || !/^\d{1,2}$/.test(hour)) return null;
  const at = `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  if (dayOfWeek === '*') return `Every day at ${at}`;
  if (dayOfWeek === '1-5' || dayOfWeek.toUpperCase() === 'MON-FRI') return `Every weekday at ${at}`;
  const day = WEEKDAY_NAMES[dayOfWeek.toUpperCase()];
  return day === undefined ? null : `Every ${day} at ${at}`;
}

function quotedValue(condition: string | null, name: string): string | null {
  if (condition === null) return null;
  return new RegExp(`(?:^|[^A-Za-z0-9_])(?:[A-Za-z_]\\w*\\.)?${name}\\s*==\\s*"([^"]*)"`).exec(condition)?.[1] ?? null;
}

const PLATFORM_EVENTS: Record<string, string> = {
  'Run Failed': 'Another automation fails',
  'Run Paused': 'A run pauses at its cost limit',
};

export function describeListen(input: { kind: string | null; address: string | null; configKey: string | null }): ListenDescription {
  const { kind, address } = input;
  if (kind === null) return { system: null, phrase: 'A listener', condition: address };
  if (kind === 'manual') return { system: kind, phrase: 'Called directly', condition: null };

  const label = systemLabel(kind);
  const hops = address === null ? null : hopsOf(address);
  if (address !== null && hops === null) return { system: kind, phrase: `New ${label} events`, condition: address };
  const last = hops === null ? null : splitHop(hops[hops.length - 1]!);
  const several = hops !== null && hops.length > 1;
  const condition = several ? address : (last?.condition ?? null);

  if (kind === 'cron') {
    const schedule = input.configKey ?? quotedValue(condition, 'Schedule');
    const zone = quotedValue(condition, 'Zone') ?? 'UTC';
    if (schedule === null) return { system: kind, phrase: 'On a schedule', condition };
    return { system: kind, phrase: cronWords(schedule) ?? `On schedule ${schedule}`, condition: zone };
  }
  if (kind === 'system') {
    if (condition === null) return { system: kind, phrase: 'Platform event', condition };
    const event = quotedValue(condition, 'Kind');
    const lone = /^\s*(?:[A-Za-z_]\w*\.)?Kind\s*==\s*"[^"]*"\s*$/.test(condition);
    if (!several && event !== null && lone) {
      return { system: kind, phrase: PLATFORM_EVENTS[event] ?? `Platform event: ${event}`, condition: null };
    }
    return { system: kind, phrase: 'Platform event', condition };
  }
  const edges = edgeWords(last?.edge ?? '');
  // `email` listening for `Emails` reads "New emails", not "New email emails".
  const phrase = edges.startsWith(label.toLowerCase()) ? `New ${edges}` : `New ${label} ${edges}`;
  return { system: kind, phrase, condition };
}
