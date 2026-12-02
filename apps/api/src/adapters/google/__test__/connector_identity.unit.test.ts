// What a finished Google (Sheets and Drive) sign-in leaves behind: the account
// email, so the credentials page can say whose Google account a token is.

const storedPending: unknown[] = [];
jest.mock('../../../lib/pendingCredentials', () => ({
  storePendingCredentials: async (credentials: unknown) => {
    storedPending.push(credentials);
    return 'claim-token-1';
  },
}));
jest.mock('../../../lib/oauthFlows', () => ({ getFlowUserId: () => 'user-1' }));
jest.mock('../../../lib/oauthCallbackRedirect', () => ({
  resolveOAuthCallbackRedirect: () => 'https://app.example.com/google/callback?claimToken=claim-token-1',
}));

import type { Request, Response } from 'express';

import { googleCredsParser } from '../authClient';
import { GoogleAppAdapter } from '../connector';

const GRANTED = { accessToken: 'access-token', refreshToken: 'refresh-token', expiresAt: 4102444800000 };

async function connect(about: (url: string, init: RequestInit) => Promise<unknown>) {
  const fetchMock = jest.fn().mockImplementation(about);
  global.fetch = fetchMock;
  const authClient = {
    callbackUrl: 'https://app.example.com/google/callback',
    codeToToken: jest.fn().mockResolvedValue(GRANTED),
  };
  const adapter = new GoogleAppAdapter({
    authClient: authClient as unknown as ConstructorParameters<typeof GoogleAppAdapter>[0]['authClient'],
  });
  const res = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), send: jest.fn(), end: jest.fn() };
  await adapter.handleCallback(
    { query: { state: 'state-1', code: 'code-1' } } as unknown as Request,
    res as unknown as Response,
  );
  return { res, fetchMock };
}

describe('Google connect identity', () => {
  const realFetch = global.fetch;
  beforeEach(() => {
    storedPending.length = 0;
  });
  afterAll(() => {
    global.fetch = realFetch;
  });

  it('stores the account email Drive reports for the fresh token', async () => {
    const { res, fetchMock } = await connect(async () => ({ ok: true, json: async () => ({ user: { emailAddress: 'ops@x.com' } }) }));

    expect(res.redirect).toHaveBeenCalled();
    expect(storedPending).toEqual([{ ...GRANTED, accountEmail: 'ops@x.com' }]);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ headers: { Authorization: 'Bearer access-token' } });
  });

  it('still connects, storing no email, when Drive will not say', async () => {
    const { res } = await connect(async () => {
      throw new Error('network down');
    });

    expect(res.redirect).toHaveBeenCalled();
    expect(storedPending).toEqual([GRANTED]);
  });

  it('gives up on a Drive that does not answer, storing no email', async () => {
    const { res, fetchMock } = await connect(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );

    expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    expect(res.redirect).toHaveBeenCalled();
    expect(storedPending).toEqual([GRANTED]);
  }, 10_000);

  it('still connects when Drive answers with an error status', async () => {
    const { res } = await connect(async () => ({ ok: false, status: 403, json: async () => ({}) }));

    expect(res.redirect).toHaveBeenCalled();
    expect(storedPending).toEqual([GRANTED]);
  });

  it('parses stored rows with and without the email, keeping it when present', () => {
    expect(googleCredsParser.parse(GRANTED)).toEqual(GRANTED);
    expect(googleCredsParser.parse({ ...GRANTED, accountEmail: 'ops@x.com' })).toEqual({
      ...GRANTED,
      accountEmail: 'ops@x.com',
    });
  });
});
