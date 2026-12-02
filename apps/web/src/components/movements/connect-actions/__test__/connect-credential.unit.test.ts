jest.mock('@/lib/trpc', () => ({ trpc: { useUtils: () => ({}) } }));

import type { Grantee } from '@/components/access/grantees';
import { runConnectAction } from '../registry';
import '../connect-credential';

const SLACK = { kind: 'type', type: 'SLACK' };

function client(options: { services?: unknown[] } = {}) {
  const services = { query: jest.fn(async () => options.services ?? [{ ref: SLACK, how: 'sign-in' }]) };
  const startSignIn = { mutate: jest.fn(async () => ({ url: 'https://slack.test/authorize' })) };
  const create = { mutate: jest.fn(async () => ({ id: 'cred-1' })) };
  return { startSignIn, create, client: { views: { credentials: { services, startSignIn, create } } } as any };
}

/** The popup finishes: a claim arrives on the channel the handler listens on. */
function popupThatSignsIn() {
  const channels: { onmessage?: (event: { data: unknown }) => void; close: () => void }[] = [];
  class FakeChannel {
    onmessage?: (event: { data: unknown }) => void;
    constructor() {
      channels.push(this);
    }
    close() {}
  }
  Object.assign(globalThis, {
    BroadcastChannel: FakeChannel,
    window: {
      // Opened blank; once sent to the provider, the sign-in finishes.
      open: () => ({
        closed: false,
        close() {},
        location: {
          set href(_url: string) {
            setTimeout(() => channels[0]?.onmessage?.({ data: { claimToken: 'claim-1' } }), 0);
          },
        },
      }),
    },
  });
}

describe('connecting a credential from the editor', () => {
  it('asks who may use the connection first, and starts nothing when the person declines', async () => {
    const { startSignIn, create, client: c } = client();
    const chooseUse = jest.fn(async () => null);
    await runConnectAction('connect-credential', { adapter: 'slack', serviceType: 'SLACK', client: c, refreshInstance: jest.fn(), chooseUse });
    expect(chooseUse).toHaveBeenCalledTimes(1);
    expect(startSignIn.mutate).not.toHaveBeenCalled();
    expect(create.mutate).not.toHaveBeenCalled();
  });

  it('creates the credential with the chosen list and the claim, once the person has finished the sign-in', async () => {
    const { startSignIn, create, client: c } = client();
    popupThatSignsIn();
    const use: Grantee[] = [{ kind: 'user', userId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }];

    await runConnectAction('connect-credential', {
      adapter: 'slack',
      serviceType: 'SLACK',
      client: c,
      refreshInstance: jest.fn(),
      chooseUse: jest.fn(async () => use),
    });

    expect(startSignIn.mutate).toHaveBeenCalledWith({ service: SLACK });
    expect(create.mutate).toHaveBeenCalledWith({
      service: SLACK,
      name: 'slack',
      use,
      entry: { kind: 'claim', claimToken: 'claim-1' },
    });
  });

  it('fails for a service this server does not sign in to', async () => {
    const { client: c } = client({ services: [{ ref: { kind: 'type', type: 'ATTIO' }, how: 'key' }] });
    await expect(
      runConnectAction('connect-credential', {
        adapter: 'attio',
        serviceType: 'ATTIO',
        client: c,
        refreshInstance: jest.fn(),
        chooseUse: jest.fn(async () => [{ kind: 'team' as const }]),
      }),
    ).rejects.toThrow('No sign-in for ATTIO on this server.');
  });
});
