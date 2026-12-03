import type { InstanceSchema } from 'movement-lang';

import type { WalkedEdge, WalkedNode, WalkedProperty } from '../../translation_graph/movement/walk';
import { eventsBelowRoot, listenExample, offerOfNode, offerOfSchema, RECORD_FIELDS_SHOWN, toolsOfNode, toolsOfSchema } from '../offer';

const prop = (overrides: Partial<WalkedProperty> = {}): WalkedProperty => ({
  type: 'text',
  readable: true,
  writable: true,
  required: false,
  ...overrides,
});

const edge = (name: string, overrides: Partial<WalkedEdge> = {}): WalkedEdge => ({
  name,
  cardinality: 'many',
  readable: false,
  writable: false,
  ...overrides,
});

const rootOf = (edges: WalkedEdge[]): WalkedNode => ({ name: 'Root', properties: {}, position: '', edges });

const ROOT = rootOf([
  edge('Ticks', {
    description: "A schedule's ticks",
    listenable: true,
    target: { name: 'Tick', properties: { 'Fired at': prop({ type: 'date', writable: false }) } },
  }),
  edge('Companies', {
    readable: true,
    writable: true,
    target: { name: 'Company', properties: { Name: prop({ description: 'The company name' }) } },
  }),
  edge('Notes', { readable: true, target: { name: 'Note', stub: true, hint: 'one hop away' } }),
]);

const emptyListenSchema = (collections: InstanceSchema['collections']): InstanceSchema => ({ positions: {}, collections, writableRoots: {} });

describe('offerOfNode', () => {
  it('turns listenable edges into events and readable or writable edges into record types', () => {
    const { events, records } = offerOfNode({ node: ROOT, methods: ['createRecord', 'updateRecord'] });
    expect(events).toEqual([{ name: 'Ticks', description: "A schedule's ticks", fields: [{ name: 'Fired at', type: 'date', description: null }] }]);
    expect(records).toEqual([
      { name: 'Companies', description: null, read: true, create: true, update: true, delete: false, fields: [{ name: 'Name', type: 'text', description: 'The company name' }], moreFields: 0 },
      { name: 'Notes', description: null, read: true, create: false, update: false, delete: false, fields: null, moreFields: 0 },
    ]);
  });

  it('shows required fields first and counts the rest past six', () => {
    const properties: Record<string, WalkedProperty> = {};
    for (let i = 1; i <= 9; i++) properties[`F${i}`] = prop({ required: i === 7 || i === 9 });
    const node = rootOf([edge('Deals', { readable: true, target: { name: 'Deal', properties } })]);
    const [deals] = offerOfNode({ node, methods: [] }).records;
    expect(RECORD_FIELDS_SHOWN).toBe(6);
    expect(deals?.fields?.map((f) => f.name)).toEqual(['F7', 'F9', 'F1', 'F2', 'F3', 'F4']);
    expect(deals?.moreFields).toBe(3);
  });

  it('puts identifying fields after required ones and before the rest', () => {
    const node = rootOf([
      edge('People', {
        readable: true,
        target: { name: 'Person', unique: [['Email']], properties: { Nickname: prop(), Email: prop(), Name: prop({ required: true }) } },
      }),
    ]);
    expect(offerOfNode({ node, methods: [] }).records[0]?.fields?.map((f) => f.name)).toEqual(['Name', 'Email', 'Nickname']);
  });

  it('allows delete only where the adapter deletes and the edge is writable', () => {
    const landing = { name: 'X', properties: { A: prop() } };
    const node = rootOf([
      edge('Writable', { readable: true, writable: true, target: landing }),
      edge('ReadOnly', { readable: true, target: landing }),
    ]);
    const deletable = (methods: string[]) => offerOfNode({ node, methods }).records.map((r) => [r.name, r.delete]);
    expect(deletable(['deleteRecord'])).toEqual([['Writable', true], ['ReadOnly', false]]);
    expect(deletable(['createRecord'])).toEqual([['Writable', false], ['ReadOnly', false]]);
  });

  it('allows update only where the adapter updates and some field is writable', () => {
    const node = rootOf([
      edge('Open', { writable: true, target: { name: 'A', properties: { X: prop({ writable: true }) } } }),
      edge('Frozen', { writable: true, target: { name: 'B', properties: { X: prop({ writable: false }) } } }),
    ]);
    expect(offerOfNode({ node, methods: ['updateRecord'] }).records.map((r) => [r.name, r.update])).toEqual([['Open', true], ['Frozen', false]]);
    expect(offerOfNode({ node, methods: [] }).records.map((r) => r.update)).toEqual([false, false]);
  });

  it('takes an event description from its landing when the edge has none', () => {
    const node = rootOf([edge('Changes', { listenable: true, target: { name: 'Change', description: 'One change', properties: {} } })]);
    expect(offerOfNode({ node, methods: [] }).events).toEqual([{ name: 'Changes', description: 'One change', fields: [] }]);
  });
});

describe('listenExample', () => {
  const CRON_ROOT = rootOf([edge('Ticks', { listenable: true })]);
  const MANUAL_ROOT = rootOf([edge('Invocations', { listenable: true })]);

  it('prints a listen on Schedule with its bounding field', () =>
    expect(listenExample({ unit: 'cron', node: CRON_ROOT, schema: emptyListenSchema({ Ticks: { target: 'Tick', boundedBy: ['Schedule'] } }) }))
      .toBe('listen to cron-[t:Ticks WHERE t.Schedule == "…"]-> fire `My automation`'));

  it('prints a listen with no bound as a bare hop', () =>
    expect(listenExample({ unit: 'manual', node: MANUAL_ROOT, schema: null })).toBe('listen to manual-[i:Invocations]-> fire `My automation`'));

  it('backticks an edge name with a space', () =>
    expect(listenExample({ unit: 'manual', node: rootOf([edge('Record Change', { listenable: true })]), schema: null }))
      .toBe('listen to manual-[r:`Record Change`]-> fire `My automation`'));

  it('answers null when nothing is listenable', () => {
    expect(listenExample({ unit: 'cron', node: rootOf([edge('Ticks')]), schema: null })).toBeNull();
  });

  it('answers null for a system that is not a run host unit', () => {
    expect(listenExample({ unit: 'attio', node: CRON_ROOT, schema: null })).toBeNull();
  });
});

describe('toolsOfNode', () => {
  it('lists tools by name', () => {
    const node = rootOf([edge('search_issues', { description: 'Search' }), edge('create_issue')]);
    expect(toolsOfNode(node)).toEqual([
      { name: 'create_issue', description: null },
      { name: 'search_issues', description: 'Search' },
    ]);
  });
});

describe('toolsOfSchema', () => {
  it('lists collections as tools, described on the collection or on its type', () => {
    const schema: InstanceSchema = {
      positions: { search_issues: { properties: {}, edges: {}, description: 'Search' } },
      collections: { search_issues: { target: 'search_issues' }, create_issue: { target: 'create_issue', readable: false, description: 'Files an issue.' } },
      writableRoots: {},
    };
    expect(toolsOfSchema(schema)).toEqual([
      { name: 'create_issue', description: 'Files an issue.' },
      { name: 'search_issues', description: 'Search' },
    ]);
  });
});

// A Listen-Fire server that does not walk, described by its schema alone: the
// dev loop's Acme CRM, whose `Company` is listened to and written, never listed,
// and whose companies each carry a listenable comment thread.
const CRM_SCHEMA: InstanceSchema = {
  positions: {
    Company: {
      properties: { id: 'text', Name: 'text', Description: 'text' },
      edges: { Comments: { target: 'Comment', listenable: true } },
      description: 'A company.',
      fieldDocs: { Name: 'What the company is called' },
    },
    Comment: { properties: { Id: 'text', Text: 'text' }, edges: {} },
    Note: { properties: {}, edges: {}, undescribed: true },
  },
  collections: {
    Company: { target: 'Company', readable: false, listenable: true },
    Notes: { target: 'Note' },
  },
  writableRoots: { Company: { fields: { Name: 'text', Description: 'text', Secret: 'text' }, resultShape: {}, requiredFields: ['Description'] } },
};

describe('offerOfSchema', () => {
  const offer = offerOfSchema({ schema: CRM_SCHEMA, methods: ['createRecord', 'updateRecord', 'deleteRecord'] });

  it('listens to a listenable collection, then to the listenable edges on what it lands on', () => {
    expect(offer.events).toEqual([
      {
        name: 'Company',
        description: 'A company.',
        fields: [
          { name: 'id', type: 'text', description: null },
          { name: 'Name', type: 'text', description: 'What the company is called' },
          { name: 'Description', type: 'text', description: null },
        ],
      },
      {
        name: 'Company → Comments',
        description: null,
        fields: [
          { name: 'Id', type: 'text', description: null },
          { name: 'Text', type: 'text', description: null },
        ],
      },
    ]);
  });

  it('reads and writes each collection that is listed or written, required fields first, write-only fields included', () => {
    expect(offer.records).toEqual([
      {
        name: 'Company',
        description: 'A company.',
        read: false,
        create: true,
        update: true,
        delete: true,
        fields: [
          { name: 'Description', type: 'text', description: null },
          { name: 'Name', type: 'text', description: 'What the company is called' },
          { name: 'Secret', type: 'text', description: null },
          { name: 'id', type: 'text', description: null },
        ],
        moreFields: 0,
      },
      { name: 'Notes', description: null, read: true, create: false, update: false, delete: false, fields: null, moreFields: 0 },
    ]);
  });

  it('allows update and delete only where the adapter does them', () => {
    const [company] = offerOfSchema({ schema: CRM_SCHEMA, methods: ['createRecord'] }).records;
    expect([company?.create, company?.update, company?.delete]).toEqual([true, false, false]);
  });
});

describe('eventsBelowRoot', () => {
  it("names an event by both hops and leaves its fields out where its landing isn't described", () => {
    const schema: InstanceSchema = {
      positions: {
        Organization: { properties: {}, edges: { Changes: { target: 'Organization Change', listenable: true, description: 'What happens to this organization' }, People: { target: 'Person' } } },
        'Organization Change': { properties: {}, edges: {}, undescribed: true },
      },
      collections: {},
      writableRoots: {},
    };
    expect(eventsBelowRoot({ schema, from: [{ collection: 'Organizations', type: 'Organization' }, { collection: 'People', type: 'Person' }] })).toEqual([
      { name: 'Organizations → Changes', description: 'What happens to this organization', fields: null },
    ]);
  });
});
