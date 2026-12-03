// A team plugin's declarations as the language writes them: the import line a
// program starts with, and the types of a plugin's arguments and answer, spelled
// as the checker spells a type in its own messages (`text[]`, `number | null`,
// `dict(text)`), so a page about a plugin and a diagnostic about its call
// read alike.

import { neverAsAny, pluginProgramNameOf, type PluginArgType, type PluginSpec, type SchemaFieldType, type SchemaPositionRef } from 'movement-lang';
import { pluginName } from 'movement-lang/parser/surface';

/** A member of a union is parenthesised where it would otherwise read as part
 *  of a bigger type (`(text | number)[]`, `(text | null) & Brand<…>`). */
function isCompound(type: PluginArgType): boolean {
  if (typeof type === 'string') return false;
  switch (type.kind) {
    case 'union':
    case 'branded':
    case 'maybeAbsent':
      return true;
    case 'enum':
      return type.options.length + (type.open !== undefined ? 1 : 0) > 1;
    case 'list':
    case 'tuple':
    case 'dict':
    case 'owned':
    case 'record':
      return false;
    default:
      return neverAsAny(type);
  }
}

function wrapped(type: PluginArgType): string {
  const text = pluginArgTypeText(type);
  return isCompound(type) ? `(${text})` : text;
}

function stringLiteral(value: string): string {
  return JSON.stringify(value);
}

function positionText(position: SchemaPositionRef): string {
  switch (position.kind) {
    case 'position':
      return position.position;
    case 'union':
      return position.union;
    default:
      return neverAsAny(position);
  }
}

/** Members of a union, each once, and `null` last as a program writes one. */
function unionText(members: readonly PluginArgType[]): string {
  const spelled = [...new Set(members.map(pluginArgTypeText))];
  const withoutNull = spelled.filter((member) => member !== 'null');
  return (spelled.length === withoutNull.length ? withoutNull : [...withoutNull, 'null']).join(' | ');
}

/** A plugin argument's type, or `?` for an argument nobody typed. */
export function pluginArgTypeText(type: PluginArgType | undefined): string {
  if (type === undefined) return '?';
  if (typeof type === 'string') return type === 'absent' ? 'null' : type;
  switch (type.kind) {
    case 'list':
      return `${wrapped(type.of)}[]`;
    case 'tuple':
      return `[${type.of.map((slot) => (slot === null ? '?' : pluginArgTypeText(slot))).join(', ')}]`;
    case 'dict':
      return `dict(${pluginArgTypeText(type.of)})`;
    case 'enum': {
      const options = type.options.map(stringLiteral);
      return (type.open !== undefined ? [...options, '…'] : options).join(' | ') || 'never';
    }
    case 'owned':
      return type.name;
    case 'maybeAbsent':
      return unionText([type.of, 'absent']);
    case 'branded': {
      const brands = [...new Set(type.brands)].sort().map((brand) => `Brand<${stringLiteral(brand)}>`);
      return [wrapped(type.of), ...brands].join(' & ');
    }
    case 'record':
      return positionText(type.position);
    case 'union':
      return unionText(type.of);
    default:
      return neverAsAny(type);
  }
}

function fieldsText(fields: Record<string, SchemaFieldType>): string {
  const keys = Object.entries(fields).map(([name, type]) => {
    // A field that may be absent is written as an optional key.
    if (typeof type !== 'string' && type.kind === 'maybeAbsent') return `${name}?: ${pluginArgTypeText(type.of)}`;
    return `${name}: ${pluginArgTypeText(type)}`;
  });
  return `{ ${keys.join(', ')} }`;
}

/** What a plain call hands back, or null when the plugin declares nothing. */
export function pluginOutputText(output: PluginSpec['output']): string | null {
  if (output === undefined) return null;
  switch (output.kind) {
    case 'value':
      return pluginArgTypeText(output.type);
    case 'record':
      return output.maybeAbsent === true ? `${fieldsText(output.fields)} | null` : fieldsText(output.fields);
    case 'records':
      return `${fieldsText(output.fields)}[]`;
    default:
      return neverAsAny(output);
  }
}

/** The package tag's last segment as an identifier: `@acme/words` is `words`. */
export function pluginAlias(packageTag: string): string {
  const last = packageTag.slice(packageTag.lastIndexOf('/') + 1);
  return last.replace(/[^A-Za-z0-9_]/g, '_');
}

export function pluginImportLine(packageTag: string): string {
  return `import { \`${packageTag}\` as ${pluginAlias(packageTag)} } from plugins`;
}

/** A plugin's call after its package's import line, as the checker binds the
 *  member: the language's own plugin name, so `is-short` is `words.isShort`. */
export function pluginCall(packageTag: string, plugin: { key: string; spec: PluginSpec }): string {
  return `${pluginAlias(packageTag)}.${pluginName(pluginProgramNameOf(plugin.key, plugin.spec))}`;
}

/** A plugin's call with its arguments, as a program writes it: `words.isShort(text)`. */
export function pluginSignature(packageTag: string, plugin: { key: string; spec: PluginSpec }): string {
  return `${pluginCall(packageTag, plugin)}(${plugin.spec.args.join(', ')})`;
}
