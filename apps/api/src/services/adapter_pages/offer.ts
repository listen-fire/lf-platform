// What an adapter offers, read off one walked node (or, for an adapter that
// does not walk, its schema): the events a listen can start from, the record
// types a movement can read and write, the tools of an MCP server, and a
// listen written the way a program would write it.

import { fieldTypeOfSchema } from 'legacy-lang';
import { RUN_HOST_UNITS } from 'movement-lang/language_version';
import { spellName } from 'movement-lang/parser/ast';
import type { InstanceSchema, PositionSchema, SchemaFieldType } from 'movement-lang';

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

/** A described position, or null where nobody has looked at it. */
export function describedPosition(schema: InstanceSchema, type: string): PositionSchema | null {
  const position = schema.positions[type];
  return position === undefined || position.undescribed === true ? null : position;
}

const schemaFieldOf = (input: { name: string; type: SchemaFieldType; docs: Record<string, string> | undefined }): OfferedField => ({
  name: input.name,
  type: compactType(fieldTypeOfSchema(input.type)),
  description: input.docs?.[input.name] ?? null,
});

function positionFields(position: PositionSchema | null): OfferedField[] | null {
  if (position === null) return null;
  return Object.entries(position.properties).map(([name, type]) => schemaFieldOf({ name, type, docs: position.fieldDocs }));
}

/** Where the walk stops at the root, a listen can still start one hop down: a
 *  listenable edge on the type a root collection lands on (Affinity's
 *  `crm-[:Organization]->-[c:Changes]->`). Named by both hops, in order. */
export function eventsBelowRoot(input: { schema: InstanceSchema; from: readonly { collection: string; type: string }[] }): OfferedEvent[] {
  return input.from.flatMap(({ collection, type }) => {
    const position = describedPosition(input.schema, type);
    if (position === null) return [];
    return Object.entries(position.edges)
      .filter(([, edge]) => edge.listenable === true)
      .map(([name, edge]): OfferedEvent => {
        const landing = describedPosition(input.schema, edge.target);
        return {
          name: `${collection} → ${name}`,
          description: edge.description ?? landing?.description ?? null,
          fields: positionFields(landing),
        };
      });
  });
}

/**
 * What an adapter that does not walk offers (a Listen-Fire server whose
 * manifest has no `edgesFrom`): the same events and record types, read off its
 * schema's root collections instead of a walked root.
 */
export function offerOfSchema(input: { schema: InstanceSchema; methods: readonly string[] }): { events: OfferedEvent[]; records: OfferedRecordType[] } {
  const { schema } = input;
  const writeShape = (type: string) => schema.writableRoots[type] ?? schema.createShapes?.[type];
  const collections = Object.entries(schema.collections);

  const rootEvents = collections
    .filter(([, collection]) => collection.listenable === true)
    .map(([name, collection]): OfferedEvent => {
      const landing = describedPosition(schema, collection.target);
      return { name, description: collection.description ?? landing?.description ?? null, fields: positionFields(landing) };
    });

  const records = collections
    .filter(([, collection]) => collection.readable !== false || writeShape(collection.target) !== undefined)
    .map(([name, collection]): OfferedRecordType => {
      const position = describedPosition(schema, collection.target);
      const shape = writeShape(collection.target);
      const docs = { ...shape?.fieldDocs, ...position?.fieldDocs };
      const surface: Record<string, SchemaFieldType> = { ...shape?.fields, ...position?.properties };
      const required = new Set(shape?.requiredFields ?? []);
      const unique = new Set((shape?.nativeUniqueness ?? []).flat());
      const rank = (field: string) => (required.has(field) ? 0 : unique.has(field) ? 1 : 2);
      const ordered =
        position === null && shape === undefined
          ? null
          : Object.entries(surface)
              .map((entry, index) => ({ entry, index }))
              .sort((a, b) => rank(a.entry[0]) - rank(b.entry[0]) || a.index - b.index)
              .map(({ entry: [field, type] }) => schemaFieldOf({ name: field, type, docs }));
      return {
        name,
        description: collection.description ?? position?.description ?? null,
        read: collection.readable !== false,
        create: shape !== undefined,
        update: input.methods.includes('updateRecord') && Object.keys(shape?.fields ?? {}).length > 0,
        delete: input.methods.includes('deleteRecord') && shape !== undefined,
        fields: ordered === null ? null : ordered.slice(0, RECORD_FIELDS_SHOWN),
        moreFields: ordered === null ? 0 : Math.max(ordered.length - RECORD_FIELDS_SHOWN, 0),
      };
    });

  const below = eventsBelowRoot({ schema, from: collections.map(([collection, { target }]) => ({ collection, type: target })) });
  return { events: [...rootEvents, ...below], records };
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
