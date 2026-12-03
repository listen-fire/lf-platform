// What an adapter offers, read off one walked node: the events a listen can
// start from, the record types a movement can read and write, the tools of an
// MCP server, and a listen written the way a program would write it.

import { RUN_HOST_UNITS } from 'movement-lang/language_version';
import { spellName } from 'movement-lang/parser/ast';
import type { InstanceSchema } from 'movement-lang';

import { compactType } from '../translation_graph/movement/connection_digest';
import type { WalkedEdge, WalkedNode, WalkedProperty } from '../translation_graph/movement/walk';

export interface OfferedField {
  name: string;
  type: string;
  description: string | null;
}

export interface OfferedEvent {
  name: string;
  description: string | null;
  /** Null when the landing is not described (a stub) or absent. */
  fields: OfferedField[] | null;
}

export interface OfferedRecordType {
  name: string;
  description: string | null;
  read: boolean;
  create: boolean;
  update: boolean;
  delete: boolean;
  fields: OfferedField[] | null;
  moreFields: number;
}

export interface OfferedTool {
  name: string;
  description: string | null;
}

export const RECORD_FIELDS_SHOWN = 6;

/** The landing's properties, or null when the edge lands on a stub or nothing. */
function landingProperties(edge: WalkedEdge): Record<string, WalkedProperty> | null {
  const { target } = edge;
  if (target === undefined || target.stub === true) return null;
  return target.properties;
}

const fieldOf = (name: string, property: WalkedProperty): OfferedField => ({
  name,
  type: compactType(property.type),
  description: property.description ?? null,
});

function identifying(edge: WalkedEdge): Set<string> {
  const { target } = edge;
  return new Set(target === undefined || target.stub === true ? [] : (target.unique ?? []).flat());
}

/** Required first, then those that identify a record, then the rest; each group in the walk's order. */
function orderedFields(edge: WalkedEdge, properties: Record<string, WalkedProperty>): OfferedField[] {
  const unique = identifying(edge);
  const rank = ([name, property]: [string, WalkedProperty]) => (property.required ? 0 : unique.has(name) ? 1 : 2);
  return Object.entries(properties)
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => rank(a.entry) - rank(b.entry) || a.index - b.index)
    .map(({ entry: [name, property] }) => fieldOf(name, property));
}

const descriptionOf = (edge: WalkedEdge): string | null => edge.description ?? edge.target?.description ?? null;

export function offerOfNode(input: { node: WalkedNode; methods: readonly string[] }): { events: OfferedEvent[]; records: OfferedRecordType[] } {
  const events = input.node.edges
    .filter((edge) => edge.listenable === true)
    .map((edge): OfferedEvent => {
      const properties = landingProperties(edge);
      return {
        name: edge.name,
        description: descriptionOf(edge),
        fields: properties === null ? null : Object.entries(properties).map(([name, property]) => fieldOf(name, property)),
      };
    });
  const records = input.node.edges
    .filter((edge) => edge.readable || edge.writable)
    .map((edge): OfferedRecordType => {
      const properties = landingProperties(edge);
      const someWritable = properties !== null && Object.values(properties).some((property) => property.writable);
      const ordered = properties === null ? null : orderedFields(edge, properties);
      return {
        name: edge.name,
        description: descriptionOf(edge),
        read: edge.readable,
        create: edge.writable,
        update: input.methods.includes('updateRecord') && someWritable,
        delete: input.methods.includes('deleteRecord') && edge.writable,
        fields: ordered === null ? null : ordered.slice(0, RECORD_FIELDS_SHOWN),
        moreFields: ordered === null ? 0 : Math.max(ordered.length - RECORD_FIELDS_SHOWN, 0),
      };
    });
  return { events, records };
}

export function toolsOfNode(node: WalkedNode): OfferedTool[] {
  return node.edges
    .map((edge): OfferedTool => ({ name: edge.name, description: edge.description ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * An MCP server's walk has no root node: its tools are the schema's
 * collections, each described on the collection or on the type it lands on.
 */
export function toolsOfSchema(schema: InstanceSchema): OfferedTool[] {
  return Object.entries(schema.collections)
    .map(([name, collection]): OfferedTool => ({ name, description: collection.description ?? schema.positions[collection.target]?.description ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The first event a run host unit offers, as the listen a program would write for it. */
export function listenExample(input: { unit: string; node: WalkedNode; schema: InstanceSchema | null }): string | null {
  if (!RUN_HOST_UNITS.includes(input.unit)) return null;
  const edge = input.node.edges.find((candidate) => candidate.listenable === true);
  if (edge === undefined) return null;
  const first = edge.name.charAt(0).toLowerCase();
  const alias = /^[a-z]$/.test(first) ? first : 'e';
  const bounding = input.schema?.collections[edge.name]?.boundedBy ?? [];
  const where = bounding.length === 0 ? '' : ` WHERE ${bounding.map((field) => `${alias}.${spellName(field)} == "…"`).join(' AND ')}`;
  return `listen to ${input.unit}-[${alias}:${spellName(edge.name)}${where}]-> fire \`My automation\``;
}
