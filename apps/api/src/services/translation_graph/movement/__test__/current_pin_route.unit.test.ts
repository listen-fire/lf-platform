// A movement on a pin the installed language reads is judged by the wasm
// checker alone, against the run snapshot: neither legacy-lang's TypeScript
// checker nor the interpretability scan is asked. A legacy id
// keeps both. A pin the installed language does not read is its version
// diagnostic alone, nothing asked.

// eslint-disable-next-line @typescript-eslint/no-require-imports
require('engine-contracts/expression/schemas');

const counters = { rust: 0, ts: 0, scan: 0 };
const upgradeTargets: unknown[] = [];

jest.mock('movement-lang', () => {
  const actual = jest.requireActual('movement-lang');
  return {
    ...actual,
    checkSourceInRust: (...args: unknown[]) => {
      counters.rust += 1;
      return actual.checkSourceInRust(...args);
    },
  };
});

jest.mock('legacy-lang', () => {
  const actual = jest.requireActual('legacy-lang');
  return {
    ...actual,
    checkProgram: (...args: unknown[]) => {
      counters.ts += 1;
      return actual.checkProgram(...args);
    },
    upgradeWarnings: (...args: unknown[]) => {
      upgradeTargets.push((args[2] as { languageVersion?: unknown } | undefined)?.languageVersion);
      return actual.upgradeWarnings(...args);
    },
  };
});

jest.mock('../../../movement_engine/dispatch/interpretable', () => {
  const actual = jest.requireActual('../../../movement_engine/dispatch/interpretable');
  return {
    ...actual,
    listUnsupportedConstructs: (...args: unknown[]) => {
      counters.scan += 1;
      return actual.listUnsupportedConstructs(...args);
    },
  };
});

jest.mock('../catalog', () => ({ movementCatalogForTeam: jest.fn() }));

import { LANGUAGE_VERSION, fromCatalogSnapshot, mockCatalogSnapshot, type LanguageVersion } from 'movement-lang';
import { versionOf } from '@listen-fire/language-versions';

import { diagnoseMovementSource } from '../authoring';
import { unitInstanceSchema } from '../../adapters/unit_surface';
import { MANUAL_ADAPTER_TYPE, MANUAL_SURFACE } from '../../adapters/manual';
import { checkInstalled, routeOf } from '../language_route';
import { NEWER_LINE, OLDER_LINE, SAME_LINE } from '../../../../test/language_lines';

const BARE_MANUAL = 'function echo(run: <manual-[:Invocation]->>) {\n  return 1\n}\nlisten to manual-[:Invocations]-> fire echo\n';
/** The same listen as the legacy versions spell it. */
const LEGACY_BARE_MANUAL = 'function echo(run: <manual-[:Invocation]->>) {\n  return 1\n}\nlisten to manual fire echo\n';

const IMPORT_COMPANIES = `import { attio } from adapters
import { acme_main } from credentials

crm = connect attio using acme_main

function \`Import Companies\`(go: <manual-[:Invocation]->>) {
  write crm-[:Companies]-> {
    unique by (Name)
    Name: go.Text
  }
}

listen as "Import companies" to manual-[:Invocations]-> fire \`Import Companies\`
`;

const snapshot = mockCatalogSnapshot({
  adapters: {
    manual: { constructionArgs: [], schema: unitInstanceSchema(MANUAL_ADAPTER_TYPE, MANUAL_SURFACE) },
    attio: {
      constructionArgs: [{ name: 'credentials', kind: 'credential', required: true }],
      schema: {
        positions: { Companies: { properties: { Name: 'text' }, edges: {} } },
        collections: { Companies: { target: 'Companies' } },
        writableRoots: { Companies: { fields: { Name: 'text' }, resultShape: { externalId: 'text', Name: 'text' } } },
      },
    },
  },
  credentials: { acme_main: { adapters: ['attio'] } },
});
const catalog = fromCatalogSnapshot(snapshot);

function diagnose(source: string, languageVersion: LanguageVersion) {
  counters.rust = 0;
  counters.ts = 0;
  counters.scan = 0;
  const validation = diagnoseMovementSource(source, { catalog, snapshot, languageVersion });
  return { validation, counters: { ...counters } };
}

describe('a current pin is checked by the wasm only', () => {
  it('a manual listen validates, the wasm asked once and nothing else', () => {
    const { validation, counters: asked } = diagnose(BARE_MANUAL, LANGUAGE_VERSION);
    expect(validation.diagnostics.map((d) => d.code)).not.toContain('MOV_ENGINE_UNSUPPORTED');
    expect(validation.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(validation.ok).toBe(true);
    expect(validation.firedMovements).toEqual(['echo']);
    expect(asked).toEqual({ rust: 1, ts: 0, scan: 0 });
  });

  it('a named manual listen beside a constructed system validates the same way', () => {
    const { validation, counters: asked } = diagnose(IMPORT_COMPANIES, LANGUAGE_VERSION);
    expect(validation.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(validation.ok).toBe(true);
    expect(validation.firedMovements).toEqual(['Import Companies']);
    expect(asked).toEqual({ rust: 1, ts: 0, scan: 0 });
  });

  it('the same listen pinned to a legacy id keeps the scan, which refuses it', () => {
    const { validation, counters: asked } = diagnose(LEGACY_BARE_MANUAL, '4');
    expect(validation.ok).toBe(false);
    const unsupported = validation.diagnostics.find((d) => d.code === 'MOV_ENGINE_UNSUPPORTED');
    expect(unsupported?.message).toContain("a movement seeded from 'manual'");
    expect(asked).toEqual({ rust: 0, ts: 1, scan: 1 });
  });

  it('a pin from a newer line is its version diagnostic alone, nothing asked', () => {
    const { validation, counters: asked } = diagnose(BARE_MANUAL, NEWER_LINE);
    expect(validation.ok).toBe(false);
    expect(validation.diagnostics).toHaveLength(1);
    expect(validation.diagnostics[0]?.code).toMatch(/^MOV_LANGUAGE_VERSION_/);
    expect(validation.diagnostics[0]?.message).toContain(NEWER_LINE);
    expect(asked).toEqual({ rust: 0, ts: 0, scan: 0 });
  });

  it('throws without the run snapshot', () => {
    expect(() => diagnoseMovementSource(BARE_MANUAL, { catalog, languageVersion: LANGUAGE_VERSION })).toThrow(
      'a release pin is checked against its run snapshot',
    );
  });
});

describe('checkInstalled, on a source the wasm will not read', () => {
  it('places the refusal where the parser stopped, not at the start of the file', () => {
    const diagnostics = checkInstalled({ source: `${BARE_MANUAL}\nfunction broken( {{{{\n`, snapshot, pin: LANGUAGE_VERSION });
    expect(diagnostics).toEqual([
      expect.objectContaining({ code: 'MOV_PARSE', span: { start: { line: 6, col: 18 }, end: { line: 6, col: 18 } } }),
    ]);
  });
});

describe('routeOf', () => {
  it('reads a legacy id as legacy, the installed line as installed, and refuses any other line', () => {
    expect(routeOf('4')).toEqual({ kind: 'legacy', pin: '4' });
    expect(routeOf(LANGUAGE_VERSION)).toEqual({ kind: 'installed', pin: LANGUAGE_VERSION });
    expect(routeOf(SAME_LINE)).toEqual({ kind: 'installed', pin: SAME_LINE });
    for (const pin of [OLDER_LINE, NEWER_LINE]) {
      const route = routeOf(pin);
      expect(route.kind).toBe('refused');
      if (route.kind !== 'refused') continue;
      expect(route.diagnostic.code).toMatch(/^MOV_LANGUAGE_VERSION_/);
      expect(route.diagnostic.message).toContain(pin);
    }
  });
});

describe('routeOf, by the versions this build carries', () => {
  it('a 0.12 pin, whose engine this platform dropped, is judged by the frozen checker in its 0.12 dialect, never scanned for the TypeScript engine', () => {
    expect(versionOf('0.12.13')).toBeUndefined();
    expect(routeOf('0.12.13')).toEqual({
      kind: 'dropped',
      pin: '0.12.13',
      dialect: '5',
      diagnostic: expect.objectContaining({ code: expect.stringMatching(/^MOV_LANGUAGE_VERSION_/), message: expect.stringContaining('0.12.13') }),
    });
    const { validation, counters: asked } = diagnose(LEGACY_BARE_MANUAL, '0.12.13');
    expect(validation.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(asked).toEqual({ rust: 0, ts: 1, scan: 0 });
  });
});

describe('the only \'5\' left', () => {
  it("upgrade warnings aim at legacy-lang's '5', the only '5' left", () => {
    upgradeTargets.length = 0;
    checkInstalled({ source: IMPORT_COMPANIES, snapshot, pin: LANGUAGE_VERSION, upgradingFrom: '4' });
    expect(upgradeTargets).toEqual(['5']);

    upgradeTargets.length = 0;
    checkInstalled({ source: IMPORT_COMPANIES, snapshot, pin: LANGUAGE_VERSION });
    expect(upgradeTargets).toEqual([]);
  });
});
