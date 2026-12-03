// What a module's address must be for the doors to read it: the same sign in
// kinds a stored module may have, and no address with nothing to ask it with.
// The doors are stood on an admin and stand in for the services behind them.

const ctxUser = { id: 'user-1', teamId: 'team-1' };
const ctxPrincipal = { userId: ctxUser.id, teamId: 'team-1', access: 'admin' as const, scopes: ['*'], pinnedTeamId: null };

jest.mock('../../../../services/access/decide', () => ({
  ...jest.requireActual('../../../../services/access/decide'),
  administered: async (_principal: unknown, teamIds: string[]) => new Set(teamIds),
}));
jest.mock('../../../../services/context', () => ({
  currentContext: () => ({ user: ctxUser, principal: ctxPrincipal }),
}));

const previewMock = jest.fn();
jest.mock('../../../../services/translation_graph/adapters/remote/by_address', () => ({
  ...jest.requireActual('../../../../services/translation_graph/adapters/remote/by_address'),
  previewModule: (input: unknown) => previewMock(input),
}));

import { remoteAdapterRouter } from '../remoteAdapter';
import { trpc } from '../../trpc';

const caller = () => remoteAdapterRouter(trpc.procedure).createCaller({ authorise: async () => {} });

const address = { baseUrl: 'https://words.example.com', secret: 's3cret', authStrategy: { kind: 'bearer' as const } };

beforeEach(() => previewMock.mockReset().mockResolvedValue({ ok: true }));

describe('preview input', () => {
  it('reads a bearer address and a shared secret address, as a stored module may be', async () => {
    await caller().preview(address);
    await caller().preview({ ...address, authStrategy: { kind: 'shared_secret', header: 'x-token' } });
    expect(previewMock).toHaveBeenCalledTimes(2);
  });

  it('refuses a sign in kind a module may not have', async () => {
    await expect(caller().preview({ ...address, authStrategy: { kind: 'basic' } as never })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(previewMock).not.toHaveBeenCalled();
  });

  it('refuses an address with no secret to ask it with', async () => {
    await expect(caller().preview({ ...address, secret: '' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(previewMock).not.toHaveBeenCalled();
  });
});
