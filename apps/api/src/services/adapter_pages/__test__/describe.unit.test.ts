// The page's live read of an adapter that walks, where the root's walk stops
// short of its events: Affinity announces each record's `Changes` one hop
// down, on the type a root collection lands on. The catalog is stood in for,
// answering the way a container-shaped adapter does: an unscoped describe
// leaves every type undescribed, a scoped one describes the types it names.

import type { InstanceSchema } from 'movement-lang';
import type { AdapterManifest } from 'movement-engine/public/adapter';

import type { TeamId } from '../../../generated/kysely/core/Team';
import type { WalkedNode } from '../../translation_graph/movement/walk';

const ROOT: WalkedNode = {
  name: 'Affinity',
  position: '',
  properties: {},
  edges: [
    {
      name: 'Organization',
      cardinality: 'many',
      readable: true,
      writable: true,
      target: { name: 'Organization', properties: { Name: { type: 'text', readable: true, writable: true, required: false } } },
    },
  ],
};

const undescribed = { properties: {}, edges: {}, undescribed: true };

/** The instance's schema with each named type described, the rest undescribed. */
function schemaFor(types: readonly string[] | undefined): InstanceSchema {
  const named = new Set(types ?? []);
  return {
    positions: {
      Organization: named.has('Organization')
        ? { properties: { Name: 'text' }, edges: { Changes: { target: 'Organization Change', listenable: true, description: 'What happens to this organization' } } }
        : undescribed,
      'Organization Change': named.has('Organization Change') ? { properties: { Kind: 'text', Field: 'text' }, edges: {} } : undescribed,
    },
    collections: { Organization: { target: 'Organization' } },
    writableRoots: {},
  };
}

const mockDescribe = jest.fn();
jest.mock('../../translation_graph/movement/catalog', () => ({
  describeMovementInstance: (...args: unknown[]) => mockDescribe(...args),
  describedConnectionOf: async () => ({ id: 'cred-1', name: 'main_affinity' }),
}));
jest.mock('../../translation_graph/movement/describe_connection', () => ({
  within: <T>(promise: Promise<T>) => promise,
  resolveStubLandings: async ({ node }: { node: WalkedNode }) => node,
}));

import { describeAdapter } from '../describe';

const MANIFEST: AdapterManifest = {
  adapterType: 'affinity',
  displayName: 'Affinity',
  supportedTriggers: ['webhook'],
  methods: ['createRecord'],
  requiredCredentialType: 'AFFINITY',
};

const describeAffinity = () =>
  describeAdapter({ teamId: 'team-1' as TeamId, audience: { for: 'run' }, manifest: MANIFEST, credentialName: 'main_affinity', as: 'catalog' });

beforeEach(() => {
  mockDescribe.mockReset().mockImplementation(async ({ types }: { types?: string[] }) =>
    types === undefined ? { node: ROOT, schema: schemaFor(undefined), notes: [] } : { schema: schemaFor(types), notes: [] },
  );
});

describe('describeAdapter, for an adapter whose events are one hop below its root', () => {
  it('lists each landing type\'s events after the root\'s, with the fields of what they land on', async () => {
    const d = await describeAffinity();
    expect(d).toMatchObject({ state: 'catalog', through: { name: 'main_affinity' } });
    expect(d.state === 'catalog' ? d.events : []).toEqual([
      {
        name: 'Organization → Changes',
        description: 'What happens to this organization',
        fields: [
          { name: 'Kind', type: 'text', description: null },
          { name: 'Field', type: 'text', description: null },
        ],
      },
    ]);
    expect(d.state === 'catalog' ? d.records.map((r) => r.name) : []).toEqual(['Organization']);
  });

  it('describes the landing types first, then what their events land on, through the same credential', async () => {
    await describeAffinity();
    expect(mockDescribe.mock.calls.map(([input]: [{ types?: string[]; credentialName?: string }]) => [input.types, input.credentialName])).toEqual([
      [undefined, 'main_affinity'],
      [['Organization'], 'main_affinity'],
      [['Organization', 'Organization Change'], 'main_affinity'],
    ]);
  });

  it('still answers the root when describing the landing types fails', async () => {
    mockDescribe.mockImplementation(async ({ types }: { types?: string[] }) => {
      if (types !== undefined) throw new Error('rate limited');
      return { node: ROOT, schema: schemaFor(undefined), notes: [] };
    });
    const d = await describeAffinity();
    expect(d).toMatchObject({ state: 'catalog', events: [] });
    expect(d.state === 'catalog' ? d.records.map((r) => r.name) : []).toEqual(['Organization']);
  });
});
