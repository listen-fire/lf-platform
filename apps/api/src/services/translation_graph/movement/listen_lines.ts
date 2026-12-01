// A movement's listeners as Home shows them: each active `listen` in its current
// source, with the system it listens on and its address as written. When the
// source does not parse (a version pinned to an older release, whose parser is
// not this one), the listen rows the platform keeps stand in, without an address.

import { MovementParseError, expressionOfSlot, parseProgram, spellPathHead } from 'movement-lang';
import type { ExprSlot, ListenDeclaration, Program } from 'movement-lang';

export interface ListenLine {
  kind: string | null;
  address: string | null;
  configKey: string | null;
}

function configValueString(slot: ExprSlot): string {
  try {
    const expr = expressionOfSlot(slot);
    if (expr.type === 'static' && typeof expr.value === 'string') return expr.value;
  } catch {
    // not an expression the parser reads: fall through to the text as written
  }
  return slot.raw.trim();
}

/** Mirrors the web listeners panel (`configKeyOf`): a routing key, a watched type, or a schedule. */
function configKeyOf(listen: ListenDeclaration): string | null {
  for (const name of ['key', 'type', 'schedule']) {
    const arg = listen.config.find((a) => a.name === name);
    if (arg) return configValueString(arg.value);
  }
  return null;
}

/** instance name to adapter, via the program's constructions, import aliases resolved. */
function instanceAdapters(program: Program): Map<string, string> {
  const importOriginals = new Map<string, string>();
  const adapters = new Map<string, string>();
  for (const statement of program.statements) {
    if (statement.kind === 'import') {
      for (const { name, alias } of statement.names) {
        if (alias !== undefined) importOriginals.set(alias, name);
      }
    } else if (statement.kind === 'assign' && statement.value.kind === 'construct') {
      const callee = statement.value.construct.callee;
      adapters.set(statement.name, importOriginals.get(callee) ?? callee);
    }
  }
  return adapters;
}

export function listenLinesOf(source: string, triggers: { kind: string; configKey: string | null }[]): ListenLine[] {
  let program: Program;
  try {
    program = parseProgram(source);
  } catch (e) {
    if (!(e instanceof MovementParseError)) throw e;
    return triggers.map((t) => ({ kind: t.kind, address: null, configKey: t.configKey }));
  }
  const adapters = instanceAdapters(program);
  return program.statements
    .filter((s): s is ListenDeclaration => s.kind === 'listen')
    .map((listen) => ({
      kind: (adapters.get(listen.instance) ?? listen.instance).replace(/^@lf\//, ''),
      address: listen.path !== undefined ? spellPathHead(listen.path) : null,
      configKey: configKeyOf(listen),
    }));
}
