// A plugin on a module line runs as its module, in process: the run's
// invoker sends the call there instead of the registry, reads the module's
// answer as a registry plugin's (text, data, records, outcome, its own cost
// under its name), and a throw is no enrichment unless the run is out of
// money. A plugin a module the team installed serves is called on that
// module's server, and its failure fails the call. A plugin no module serves
// goes to the registry, and one the registry lacks fails by name.

jest.mock('../../../document', () => ({
  DocumentService: { getById: jest.fn(async () => null) },
}));

const mockTeamPluginSet = jest.fn();
const mockInvokeTeamPlugin = jest.fn();
jest.mock('../../adapters/remote/team_plugins', () => ({
  ...jest.requireActual('../../adapters/remote/team_plugins'),
  teamPluginSet: (...args: unknown[]) => mockTeamPluginSet(...args),
  invokeTeamPlugin: (...args: unknown[]) => mockInvokeTeamPlugin(...args),
}));

import { defineModule } from 'module-kit';
import { BudgetExhausted, NO_BUDGET_LIMIT, costSourceKey } from 'movement-engine/public/models';

import type { TeamId } from '../../../../generated/kysely/core/Team';
import type { BuiltinModuleTable } from '../../adapters/builtin_modules';

import { registerTransform } from '../../engine/transforms/registry';
import { PLUGIN_CALL_TIMEOUT_MS } from '../../adapters/remote/read_server';
import { TeamPluginFailed, type TeamPluginOwner, type TeamPluginSet } from '../../adapters/remote/team_plugins';
import { transformInvokerFor, UnknownPlugin } from '../transform_invoker';

const calls: Array<{ name: string; config: Record<string, unknown> }> = [];

const shout = defineModule({
  kind: 'plugin',
  name: '@lf/shout',
  credentials: [],
  plugins: [
    {
      priced: true,
      signature: {
        name: 'shout-out',
        params: [{ name: 'text', type: { kind: 'string' }, required: true }],
        dataDependency: 'none',
        additions: {},
        output: { kind: 'value', type: { kind: 'string' } },
      },
    },
  ],
  create: () => ({
    invokePlugin: async ({ name, config }) => {
      calls.push({ name, config });
      if (config.text === 'broke') throw new Error('upstream down');
      if (config.text === 'broke the bank') throw new BudgetExhausted([]);
      return { text: String(config.text).toUpperCase(), data: { loud: true }, outcome: 'shouted', costMicrodollars: 42 };
    },
  }),
});

const TABLE: BuiltinModuleTable = { 'shout-out': { kind: 'plugin', line: 'module', load: () => shout } };
const invoker = transformInvokerFor('team-1' as TeamId, TABLE);
const call = (plugin: string, text: string) =>
  invoker.invoke({ plugin, config: { text }, extractedContext: {}, budget: NO_BUDGET_LIMIT });

const INITIALS = '@acme/words/initials';
const OWNER: TeamPluginOwner = { slug: 'words', wireName: 'initials', pure: false, baseUrl: 'https://words.example.com/' };
const WORDS: TeamPluginSet = {
  specs: { [INITIALS]: { args: ['name'], priced: false, package: '@acme/words', name: 'initials', output: { kind: 'value', type: 'text' } } },
  owners: new Map([[INITIALS, OWNER]]),
  packages: [],
  skipped: [],
};
const NO_TEAM_PLUGINS: TeamPluginSet = { specs: {}, owners: new Map(), packages: [], skipped: [] };

beforeEach(() => {
  mockTeamPluginSet.mockReset().mockResolvedValue(NO_TEAM_PLUGINS);
  mockInvokeTeamPlugin.mockReset();
});

describe('a plugin on a module line', () => {
  beforeEach(() => calls.splice(0));

  it('runs as its module, by either spelling, and is read as a registry plugin is', async () => {
    for (const spelling of ['shout-out', 'shout_out']) {
      expect(await call(spelling, 'hi')).toEqual({
        text: 'HI',
        data: { loud: true },
        outcome: 'shouted',
        cost: [{ source: costSourceKey({ kind: 'plugin', name: spelling }), microdollars: 42 }],
      });
    }
    expect(calls.map((c) => c.name)).toEqual(['shout-out', 'shout_out']);
  });

  it('reads a throw as no enrichment, unless the run is out of money', async () => {
    expect(await call('shout-out', 'broke')).toEqual({});
    await expect(call('shout-out', 'broke the bank')).rejects.toBeInstanceOf(BudgetExhausted);
  });

  it('leaves a plugin no module line serves to the registry', async () => {
    registerTransform({
      signature: { name: 'whisper', params: [], dataDependency: 'none', additions: {} },
      run: async () => ({ properties: { quiet: true } }),
    } as never);
    expect(await call('whisper', 'hi')).toMatchObject({ data: { quiet: true } });
    expect(calls).toEqual([]);
  });
});

describe("a plugin a module the team installed serves", () => {
  const initials = (invoker = transformInvokerFor('team-1' as TeamId, TABLE)) =>
    invoker.invoke({ plugin: INITIALS, config: { name: 'Vireo Robotics' }, extractedContext: {}, budget: NO_BUDGET_LIMIT });

  it('is called on its server and read as a module plugin is', async () => {
    mockTeamPluginSet.mockResolvedValue(WORDS);
    mockInvokeTeamPlugin.mockResolvedValue({ text: 'VR', data: { letters: 2 }, costMicrodollars: 7 });
    expect(await initials()).toEqual({
      text: 'VR',
      data: { letters: 2 },
      cost: [{ source: costSourceKey({ kind: 'plugin', name: INITIALS }), microdollars: 7 }],
    });
    expect(mockTeamPluginSet).toHaveBeenCalledWith('team-1');
    expect(mockInvokeTeamPlugin).toHaveBeenCalledWith({
      teamId: 'team-1',
      key: INITIALS,
      owner: OWNER,
      config: { name: 'Vireo Robotics' },
      extractedContext: {},
      timeoutMs: PLUGIN_CALL_TIMEOUT_MS,
    });
  });

  it("reads the team's plugins once per invoker", async () => {
    mockTeamPluginSet.mockResolvedValue(WORDS);
    mockInvokeTeamPlugin.mockResolvedValue({ text: 'VR' });
    const invoker = transformInvokerFor('team-1' as TeamId, TABLE);
    await initials(invoker);
    await initials(invoker);
    expect(mockTeamPluginSet).toHaveBeenCalledTimes(1);
    expect(mockInvokeTeamPlugin).toHaveBeenCalledTimes(2);
  });

  it('fails the call when its server does, rather than answering no enrichment', async () => {
    mockTeamPluginSet.mockResolvedValue(WORDS);
    mockInvokeTeamPlugin.mockRejectedValue(new TeamPluginFailed({ key: INITIALS, baseUrl: OWNER.baseUrl, reason: 'it answered HTTP 500' }));
    await expect(initials()).rejects.toThrow('Plugin `@acme/words/initials` (served by https://words.example.com/) failed: it answered HTTP 500');
  });

  it('leaves a module line first: the team is not asked for a plugin a module line serves', async () => {
    mockTeamPluginSet.mockResolvedValue(WORDS);
    await call('shout-out', 'hi');
    expect(mockTeamPluginSet).not.toHaveBeenCalled();
  });

  it('fails by name a plugin no module and no registry entry serves', async () => {
    await expect(call('@acme/nothing/x', 'hi')).rejects.toBeInstanceOf(UnknownPlugin);
    expect(mockInvokeTeamPlugin).not.toHaveBeenCalled();
  });
});
