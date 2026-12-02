// What a finished Slack install leaves behind: the workspace's name beside its
// id, so the credentials page can say which workspace a token belongs to.

const storedPending: unknown[] = [];
jest.mock('../../../lib/pendingCredentials', () => ({
  storePendingCredentials: async (credentials: unknown) => {
    storedPending.push(credentials);
    return 'claim-token-1';
  },
}));
jest.mock('../../../lib/oauthFlows', () => ({ getFlowUserId: () => 'user-1' }));
jest.mock('../../../lib/oauthCallbackRedirect', () => ({
  resolveOAuthCallbackRedirect: () => 'https://app.example.com/slack/callback?claimToken=claim-token-1',
}));

import type { Request, Response } from 'express';

import { slackCredsParser } from '../webApi/apiClient';
import { SlackWebApiConnector } from '../webApi/connector';

function connector() {
  return new SlackWebApiConnector({
    clientId: 'client',
    clientSecret: 'secret',
    stateSecret: 'state-secret',
    redirectUri: 'https://app.example.com/slack/callback',
  });
}

async function install(code: string, tokenResponse: unknown) {
  global.fetch = jest.fn().mockResolvedValue({ json: async () => tokenResponse });
  const res = { redirect: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
  await connector().handleCallback(
    { query: { code, state: 'state-1' } } as unknown as Request,
    res as unknown as Response,
  );
  return res;
}

describe('Slack connect identity', () => {
  // The connector holds a 30s timer to coalesce repeat callbacks; fake it so none outlives the test.
  beforeEach(() => {
    jest.useFakeTimers();
    storedPending.length = 0;
  });
  afterEach(() => jest.useRealTimers());

  it('stores the workspace name beside its id', async () => {
    const res = await install('code-with-name', {
      ok: true,
      access_token: 'xoxb-1',
      team: { id: 'T1', name: 'Northfield' },
    });

    expect(res.redirect).toHaveBeenCalled();
    expect(storedPending).toEqual([
      { accessToken: 'xoxb-1', teamId: 'T1', teamName: 'Northfield', enterpriseId: undefined },
    ]);
  });

  it('still parses a stored row that predates the name', () => {
    expect(slackCredsParser.safeParse({ accessToken: 'xoxb-1', teamId: 'T1' }).success).toBe(true);
    expect(
      slackCredsParser.safeParse({ accessToken: 'xoxb-1', teamId: 'T1', teamName: 'Northfield' }).success,
    ).toBe(true);
  });
});
