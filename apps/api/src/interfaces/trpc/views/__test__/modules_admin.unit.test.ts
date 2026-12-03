// Adding, refreshing and removing a team's own modules is the team admins'
// alone, and every door says so by the same refusal. The services behind the
// doors are stood in for: what is tested is who may call, what a call hands on,
// and how a refusal reads.

const TEAM = 'team-1';
const ctxUser = { id: 'user-1', teamId: TEAM };
const ctxPrincipal = { userId: ctxUser.id, teamId: TEAM, access: 'write' as const, scopes: ['*'], pinnedTeamId: null };

const mockStanding = { admin: true };
jest.mock('../../../../services/access/decide', () => ({
  ...jest.requireActual('../../../../services/access/decide'),
  administered: async (_principal: unknown, teamIds: string[]) => new Set(mockStanding.admin ? teamIds : []),
  checkConnectionCreation: async () => undefined,
}));

jest.mock('../../../../services/context', () => ({
  currentContext: () => ({ user: ctxUser, principal: ctxPrincipal }),
}));

const mockModules = {
  preview: jest.fn(),
  install: jest.fn(),
  previewRefresh: jest.fn(),
  refresh: jest.fn(),
  previewRemoval: jest.fn(),
  remove: jest.fn(),
  held: jest.fn(),
};
jest.mock('../../../../services/translation_graph/adapters/remote/by_address', () => ({
  ...jest.requireActual('../../../../services/translation_graph/adapters/remote/by_address'),
  previewModule: (input: unknown) => mockModules.preview(input),
  installModuleByAddress: (input: unknown) => mockModules.install(input),
  previewRefresh: (input: unknown) => mockModules.previewRefresh(input),
  refreshModule: (input: unknown) => mockModules.refresh(input),
  previewRemoval: (input: unknown) => mockModules.previewRemoval(input),
  removeModule: (input: unknown) => mockModules.remove(input),
}));
jest.mock('../../../../services/translation_graph/adapters/remote/store', () => ({
  ...jest.requireActual('../../../../services/translation_graph/adapters/remote/store'),
  getRemoteAdapter: (input: unknown) => mockModules.held(input),
}));

import { ModuleRefused } from '../../../../services/translation_graph/adapters/remote/by_address';
import { remoteAdapterRouter } from '../remoteAdapter';
import { trpc } from '../../trpc';

const caller = () => remoteAdapterRouter(trpc.procedure).createCaller({ authorise: async () => {} });
type Caller = ReturnType<typeof caller>;

const address = { baseUrl: 'https://words.example.com', secret: 's3cret', authStrategy: { kind: 'bearer' as const } };
const team = { kind: 'team' as const };

const PROCEDURES = ['install', 'refresh', 'remove', 'preview', 'previewRefresh', 'previewRemoval'] as const;
type ProcedureName = (typeof PROCEDURES)[number];

const CALLS: Record<ProcedureName, (call: Caller) => Promise<unknown>> = {
  install: (call) => call.install({ ...address, use: [team] }),
  refresh: (call) => call.refresh({ slug: 'acme_words' }),
  remove: (call) => call.remove({ slug: 'acme_words' }),
  preview: (call) => call.preview(address),
  previewRefresh: (call) => call.previewRefresh({ slug: 'acme_words' }),
  previewRemoval: (call) => call.previewRemoval({ slug: 'acme_words' }),
};

beforeEach(() => {
  mockStanding.admin = true;
  for (const mock of Object.values(mockModules)) mock.mockReset();
  mockModules.held.mockResolvedValue({ adapter_type: 'acme_words' });
  mockModules.preview.mockResolvedValue({ ok: true });
  mockModules.install.mockResolvedValue({ slug: 'acme_words' });
  mockModules.previewRefresh.mockResolvedValue({ ok: true });
  mockModules.previewRemoval.mockResolvedValue({ dependents: { breaking: [], hiddenBreaking: 0, unverified: [], hiddenUnverified: 0, checked: 0 } });
});

describe('who may call', () => {
  it.each(PROCEDURES)('%s refuses a member who is not an admin', async (name) => {
    mockStanding.admin = false;
    await expect(CALLS[name](caller())).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: "Only the team's admins can add, refresh or remove its own adapters and plugins.",
    });
    for (const mock of [mockModules.preview, mockModules.install, mockModules.refresh, mockModules.remove]) expect(mock).not.toHaveBeenCalled();
  });

  it.each(PROCEDURES)('%s lets a team admin through', async (name) => {
    await expect(CALLS[name](caller())).resolves.toBeDefined();
  });
});

describe('install', () => {
  it('needs a use list, and stores nothing without one', async () => {
    await expect(caller().install(address)).rejects.toMatchObject({ code: 'BAD_REQUEST', message: expect.stringContaining('who may use it') });
    expect(mockModules.install).not.toHaveBeenCalled();
  });

  it('hands the use list the caller gave, with the address, to the install', async () => {
    await caller().install({ ...address, displayName: 'Words', use: [team] });
    expect(mockModules.install).toHaveBeenCalledWith(
      expect.objectContaining({ teamId: TEAM, userId: 'user-1', server: address, displayName: 'Words', use: [team] }),
    );
  });

  it('says what stopped a module being added, as a bad request', async () => {
    mockModules.install.mockRejectedValue(new ModuleRefused({ problems: [{ kind: 'slug-installed', message: 'Your team already has a module called "acme_words".' }] }));
    await expect(caller().install({ ...address, use: [team] })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Your team already has a module called "acme_words".',
    });
  });
});

describe('a module the team does not have', () => {
  it.each(['refresh', 'previewRefresh', 'previewRemoval', 'remove'] as const)('%s says so by name', async (name) => {
    mockModules.held.mockResolvedValue(null);
    await expect(CALLS[name](caller())).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Your team has no module called "acme_words".' });
    expect(mockModules.remove).not.toHaveBeenCalled();
  });
});

describe('refresh', () => {
  it('says what stopped it, as a bad request', async () => {
    mockModules.refresh.mockRejectedValue(new ModuleRefused({ failure: { kind: 'unreachable', message: 'It did not answer.' } }));
    await expect(caller().refresh({ slug: 'acme_words' })).rejects.toMatchObject({ code: 'BAD_REQUEST', message: 'It did not answer.' });
  });

  it('is previewed for the caller, so automations they may not read are counted and not named', async () => {
    await caller().previewRefresh({ slug: 'acme_words' });
    expect(mockModules.previewRefresh).toHaveBeenCalledWith({
      teamId: TEAM,
      slug: 'acme_words',
      audience: { for: ctxPrincipal },
    });
  });
});

describe('removal', () => {
  it('previews what it would break as the dependents alone', async () => {
    expect(await caller().previewRemoval({ slug: 'acme_words' })).toEqual({
      breaking: [],
      hiddenBreaking: 0,
      unverified: [],
      hiddenUnverified: 0,
      checked: 0,
    });
  });
});
