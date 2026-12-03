// The automation's diagram, as every mount receives it: drawn from the checked
// program by the pin's route, nothing drawn for a program with an error, and
// the served copy memoised on the row.

jest.mock('../catalog', () => ({ movementCatalogForTeam: jest.fn() }));
jest.mock('../store', () => ({
  getMovementRow: jest.fn(),
  listDerivedTriggerRows: jest.fn(async () => []),
  movementIdsByNames: jest.fn(async (input: { names: readonly string[] }) =>
    new Map(input.names.flatMap((name) => (name in mockFileIds ? [[name, mockFileIds[name]]] : []))),
  ),
}));
// Who may read each file, over an in-memory table: the access decision itself
// runs as it does in production.
jest.mock('../../../access/statement', () => {
  const actual = jest.requireActual('../../../access/statement');
  return {
    ...actual,
    StatementStore: {
      ...actual.StatementStore,
      grantsAmong: async (options: { ids: readonly string[]; verbs: readonly string[] }) =>
        new Map(
          options.ids.flatMap((id) => {
            const lists = mockLists.get(id);
            if (lists === undefined) return [];
            return [[id, lists.filter((entry) => options.verbs.includes(entry.verb))]];
          }),
        ),
      membersOf: async () => new Map(mockMembers),
    },
  };
});
jest.mock('../../adapters/registry', () => ({
  getAdapterManifest: (adapterType: string) =>
    adapterType === 'desk_sys'
      ? { adapterType, displayName: 'Front Desk', vocabulary: { icon: { d: 'M0 0h24v24H0z' } } }
      : adapterType === 'ledger_sys'
        ? { adapterType, displayName: 'Ledger Books' }
        : null,
}));
jest.mock('@listen-fire/bpmn', () => {
  const actual = jest.requireActual('@listen-fire/bpmn');
  return { ...actual, renderProgram: jest.fn(actual.renderProgram) };
});

import { RENDERER_VERSION, renderProgram } from '@listen-fire/bpmn';
import { LANGUAGE_VERSION } from 'movement-lang';

import { movementCatalogForTeam } from '../catalog';
import { addressesOf, projectDiagram, servedDiagram } from '../diagram';
import { getMovementRow, type MovementRow } from '../store';
import type { Grantee, Verb } from '../../../access/statement';
import {
  DIAGRAM_ENTRIES_LIBRARY_SOURCE,
  DIAGRAM_IMPORTING_SOURCE,
  DIAGRAM_LIBRARY_SOURCE,
  DIAGRAM_SNAPSHOT,
  DIAGRAM_SNAPSHOT_WITH_LIBRARY,
  DIAGRAM_SNAPSHOT_WITH_NESTED_LIBRARIES,
  DIAGRAM_SOURCE,
} from './__fixtures__/diagram/program';

const TEAM = 'team-d';

const mockFileIds: Record<string, string> = { 'lib/books': 'library-books', 'lib/entries': 'library-entries' };
const mockMembers = new Map([
  ['user-partner', 'write'],
  ['user-analyst', 'read'],
] as const);
const mockLists = new Map<string, { verb: Verb; grantee: Grantee }[]>();

const WHOLE_TEAM: { verb: Verb; grantee: Grantee }[] = [
  { verb: 'read', grantee: { kind: 'team' } },
  { verb: 'write', grantee: { kind: 'team' } },
];
const PARTNER_ONLY: { verb: Verb; grantee: Grantee }[] = [
  { verb: 'read', grantee: { kind: 'user', userId: 'user-partner' } },
  { verb: 'write', grantee: { kind: 'user', userId: 'user-partner' } },
];

function row(over: Partial<MovementRow> = {}): MovementRow {
  return {
    id: 'movement-1',
    teamId: TEAM,
    name: 'intake',
    source: DIAGRAM_SOURCE,
    description: '',
    triggerId: null,
    currentVersionId: null,
    validityStatus: null,
    validityReason: null,
    validitySourceHash: null,
    validityCheckedAt: null,
    validityConsentedAt: null,
    validityCheckedAgainst: null,
    languageVersion: LANGUAGE_VERSION,
    upgradeDiagnostics: null,
    upgradeCheckedAgainst: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...over,
  };
}

beforeEach(() => {
  jest.mocked(movementCatalogForTeam).mockResolvedValue({ runSnapshot: () => DIAGRAM_SNAPSHOT } as never);
  mockLists.clear();
  for (const id of ['movement-1', 'library-books', 'library-entries']) mockLists.set(id, WHOLE_TEAM);
});

describe('projectDiagram', () => {
  it('draws a clean program, with each write’s fields and the system’s own words', async () => {
    const result = await projectDiagram(row());
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    expect(result.view.xml).toContain('<bpmn:definitions');
    expect(result.view.rendererVersion).toBe(RENDERER_VERSION);
    expect(result.view.movement).toEqual({ id: 'movement-1', name: 'intake', validity: 'valid' });
    const write = result.view.steps.find((step) => step.kind === 'write' && step.sets?.[0]?.field === 'Title');
    expect(write?.sets?.[0]).toEqual({ field: 'Title', value: 'n.`text`', mode: 'replace' });
    expect(result.view.xml).toMatch(/name="Front Desk"[^>]*lf:icon="data:image\/svg\+xml,/);
  });

  it('draws a movement imported from another saved file as its own process, the call pointing at it', async () => {
    const runSnapshot = jest.fn(() => DIAGRAM_SNAPSHOT_WITH_LIBRARY);
    jest.mocked(movementCatalogForTeam).mockResolvedValue({ runSnapshot } as never);
    const result = await projectDiagram(row({ source: DIAGRAM_IMPORTING_SOURCE }));
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    const library = [...result.view.xml.matchAll(/<bpmn:process id="([^"]+)" name="File Org"/g)].map(([, id]) => id);
    expect(library).toHaveLength(1);
    expect(result.view.xml).toMatch(new RegExp(`<bpmn:callActivity id="[^"]+" name="File Org" calledElement="${library[0]}"`));
    const write = result.view.steps.find((step) => step.kind === 'write');
    const line = DIAGRAM_LIBRARY_SOURCE.split('\n').findIndex((text) => text.includes('write books-[:Orgs]->')) + 1;
    expect(write).toMatchObject({ file: 'lib/books', lines: { start: line, end: line } });
    // Only the library connects the ledger: its pool still carries the system's own name.
    expect(result.view.xml).toMatch(/<bpmn:participant [^>]*name="Ledger Books"/);
    // One snapshot, read once: the check and the drawing see the same files.
    expect(runSnapshot).toHaveBeenCalledTimes(1);
    expect(renderProgram).toHaveBeenCalledWith(DIAGRAM_IMPORTING_SOURCE, expect.objectContaining({ snapshot: DIAGRAM_SNAPSHOT_WITH_LIBRARY }));
  });

  describe('an imported file is drawn only when every reader of the automation may read it', () => {
    const drawnFiles = () => Object.keys(jest.mocked(renderProgram).mock.calls.at(-1)?.[1].snapshot?.files ?? {});

    it('draws a library the whole team may read, imported by an automation the whole team may read', async () => {
      jest.mocked(movementCatalogForTeam).mockResolvedValue({ runSnapshot: () => DIAGRAM_SNAPSHOT_WITH_LIBRARY } as never);
      const result = await projectDiagram(row({ source: DIAGRAM_IMPORTING_SOURCE }));
      if (!result.ok) throw new Error(JSON.stringify(result.problems));
      expect(drawnFiles()).toEqual(['lib/books']);
      expect(result.view.xml).toMatch(/<bpmn:process id="[^"]+" name="File Org"/);
      expect(result.view.steps.some((step) => step.file === 'lib/books')).toBe(true);
    });

    it('draws a library with a narrower read list as an opaque call, none of its text shown', async () => {
      mockLists.set('library-books', PARTNER_ONLY);
      jest.mocked(movementCatalogForTeam).mockResolvedValue({ runSnapshot: () => DIAGRAM_SNAPSHOT_WITH_LIBRARY } as never);
      const result = await projectDiagram(row({ source: DIAGRAM_IMPORTING_SOURCE }));
      if (!result.ok) throw new Error(JSON.stringify(result.problems));
      expect(drawnFiles()).toEqual([]);
      // The call stays, named as the importer's own text names it.
      expect(result.view.xml).toMatch(/<bpmn:callActivity id="[^"]+" name="File Org"/);
      expect(result.view.xml).not.toMatch(/<bpmn:process id="[^"]+" name="File Org"/);
      expect(result.view.xml).not.toContain('Ledger Books');
      const shown = result.view.xml + JSON.stringify(result.view.steps);
      for (const text of ['books-[:Orgs]', 'unique by', 'Title']) expect(shown).not.toContain(text);
      expect(result.view.steps.some((step) => step.file !== undefined)).toBe(false);
    });

    it('leaves out a library whose own import is narrower, and shows none of its text', async () => {
      mockLists.set('library-entries', PARTNER_ONLY);
      jest.mocked(movementCatalogForTeam).mockResolvedValue({ runSnapshot: () => DIAGRAM_SNAPSHOT_WITH_NESTED_LIBRARIES } as never);
      const result = await projectDiagram(row({ source: DIAGRAM_IMPORTING_SOURCE }));
      if (!result.ok) throw new Error(JSON.stringify(result.problems));
      expect(drawnFiles()).toEqual(['lib/books']);
      expect(result.view.xml).not.toMatch(/<bpmn:process id="[^"]+" name="Note Entry"/);
      expect(DIAGRAM_ENTRIES_LIBRARY_SOURCE).toContain('held for the partners');
      expect(result.view.xml + JSON.stringify(result.view.steps)).not.toContain('held for the partners');
      expect(result.view.steps.some((step) => step.file === 'lib/entries')).toBe(false);
    });

    // The renderer checks an imported file against the same snapshot it draws
    // from, so "lib/books" no longer checks without "lib/entries" and is drawn
    // opaque too. Safe, but narrower than the ruling; this passes once the
    // renderer can check a file against files it may not draw.
    it.failing('draws a library whose own import is narrower as its own process', async () => {
      mockLists.set('library-entries', PARTNER_ONLY);
      jest.mocked(movementCatalogForTeam).mockResolvedValue({ runSnapshot: () => DIAGRAM_SNAPSHOT_WITH_NESTED_LIBRARIES } as never);
      const result = await projectDiagram(row({ source: DIAGRAM_IMPORTING_SOURCE }));
      if (!result.ok) throw new Error(JSON.stringify(result.problems));
      expect(result.view.xml).toMatch(/<bpmn:process id="[^"]+" name="File Org"/);
      expect(result.view.xml).toMatch(/<bpmn:callActivity id="[^"]+" name="Note Entry"/);
    });

    it('draws both nested libraries when the whole team may read each', async () => {
      jest.mocked(movementCatalogForTeam).mockResolvedValue({ runSnapshot: () => DIAGRAM_SNAPSHOT_WITH_NESTED_LIBRARIES } as never);
      const result = await projectDiagram(row({ source: DIAGRAM_IMPORTING_SOURCE }));
      if (!result.ok) throw new Error(JSON.stringify(result.problems));
      expect(drawnFiles()).toEqual(['lib/books', 'lib/entries']);
      expect(result.view.xml).toMatch(/<bpmn:process id="[^"]+" name="Note Entry"/);
      expect(JSON.stringify(result.view.steps)).toContain('held for the partners');
    });
  });

  it('carries the stored ruling', async () => {
    const result = await projectDiagram(row({ validityStatus: 'unverified' }));
    expect(result.ok && result.view.movement.validity).toBe('unverified');
  });

  it('draws nothing for a program with an error', async () => {
    const result = await projectDiagram(row({ source: DIAGRAM_SOURCE.replace('Title: n.`text`', 'Ttile: n.`text`') }));
    expect(result).toMatchObject({ ok: false, reason: 'unreadable', problems: expect.arrayContaining([expect.objectContaining({ code: 'MOV_WRITE_UNKNOWN_FIELD', severity: 'error' })]) });
  });

  it.each([
    ['a legacy id', '3'],
    ['a dropped release', '0.12.13'],
    ['an earlier release', '0.15.3'],
  ])('names %s’s pin and draws nothing', async (_what, pin) => {
    const result = await projectDiagram(row({ languageVersion: pin }));
    expect(result).toMatchObject({ ok: false, problems: [expect.objectContaining({ message: expect.stringContaining(pin) })] });
    expect(movementCatalogForTeam).not.toHaveBeenCalled();
  });

  it('asks a legacy or earlier pin to be upgraded', async () => {
    const result = await projectDiagram(row({ languageVersion: '0.15.3' }));
    expect(result).toMatchObject({ ok: false, reason: 'pinned', problems: [expect.objectContaining({ code: 'MOV_LANGUAGE_VERSION_UNSUPPORTED', message: expect.stringContaining('Upgrade this automation to see its diagram') })] });
  });
});

describe('addressesOf', () => {
  const email = (movementName: string, inboundAddress: string | null) => ({ kind: 'email', movementName, inboundAddress });

  it('lends the one listener’s address', () => {
    expect(addressesOf([email('Intake', 'in+x@acme.dev')], 'Intake')).toEqual({ email: 'in+x@acme.dev' });
  });

  it('lends none when two listeners of one kind fire the automation', () => {
    expect(addressesOf([email('Intake', 'in+x@acme.dev'), email('Intake', 'in+y@acme.dev')], 'Intake')).toEqual({});
  });

  it('ignores a listener that fires another automation', () => {
    expect(addressesOf([email('Other', 'in+x@acme.dev')], 'Intake')).toEqual({});
  });
});

describe('servedDiagram', () => {
  it('draws an unchanged row once, and a saved one again', async () => {
    jest.mocked(getMovementRow).mockResolvedValue(row({ id: 'movement-cached' }));
    await servedDiagram({ teamId: TEAM, id: 'movement-cached' });
    await servedDiagram({ teamId: TEAM, id: 'movement-cached' });
    expect(renderProgram).toHaveBeenCalledTimes(1);
    jest.mocked(getMovementRow).mockResolvedValue(row({ id: 'movement-cached', updatedAt: new Date(1) }));
    await servedDiagram({ teamId: TEAM, id: 'movement-cached' });
    expect(renderProgram).toHaveBeenCalledTimes(2);
  });
});
