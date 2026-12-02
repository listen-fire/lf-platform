// The automation's diagram, as every mount receives it: drawn from the checked
// program by the pin's route, nothing drawn for a program with an error, and
// the served copy memoised on the row.

jest.mock('../catalog', () => ({ movementCatalogForTeam: jest.fn() }));
jest.mock('../store', () => ({ getMovementRow: jest.fn(), listDerivedTriggerRows: jest.fn(async () => []) }));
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

import { renderProgram } from '@listen-fire/bpmn';
import { LANGUAGE_VERSION } from 'movement-lang';

import { movementCatalogForTeam } from '../catalog';
import { addressesOf, projectDiagram, servedDiagram } from '../diagram';
import { getMovementRow, type MovementRow } from '../store';
import { DIAGRAM_IMPORTING_SOURCE, DIAGRAM_LIBRARY_SOURCE, DIAGRAM_SNAPSHOT, DIAGRAM_SNAPSHOT_WITH_LIBRARY, DIAGRAM_SOURCE } from './__fixtures__/diagram/program';

const TEAM = 'team-d';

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
});

describe('projectDiagram', () => {
  it('draws a clean program, with each write’s fields and the system’s own words', async () => {
    const result = await projectDiagram(row());
    if (!result.ok) throw new Error(JSON.stringify(result.problems));
    expect(result.view.xml).toContain('<bpmn:definitions');
    expect(result.view.rendererVersion).toBe('0.16.3');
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
