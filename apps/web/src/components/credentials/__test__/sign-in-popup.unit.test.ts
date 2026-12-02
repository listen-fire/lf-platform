import { openSignInPopup, runSignIn } from '../sign-in-popup';

/** A browser in which `window.open` gives this popup (null: blocked), and the
 *  one sign-in channel a test can post to. */
function browser(options: { blocked?: boolean } = {}) {
  const channels: { onmessage?: (event: { data: unknown }) => void; closed: boolean }[] = [];
  class FakeChannel {
    onmessage?: (event: { data: unknown }) => void;
    closed = false;
    constructor() {
      channels.push(this);
    }
    close() {
      this.closed = true;
    }
  }
  const popup = {
    closed: false,
    opener: globalThis as unknown,
    location: { href: '' },
    close() {
      this.closed = true;
    },
  };
  Object.assign(globalThis, {
    BroadcastChannel: FakeChannel,
    window: { open: () => (options.blocked ? null : popup) },
  });
  const post = (data: unknown) => channels[0]?.onmessage?.({ data });
  return { popup, post, channels };
}

afterEach(() => jest.useRealTimers());

describe('the sign-in popup', () => {
  it('opens blank, then goes to the provider and answers the claim its callback sends', async () => {
    const { popup, post } = browser();
    const signIn = openSignInPopup();
    expect(popup.location.href).toBe('');
    // The provider's page cannot reach back to this tab.
    expect(popup.opener).toBeNull();
    const outcome = signIn.go('https://provider.test/authorize');
    expect(popup.location.href).toBe('https://provider.test/authorize');
    post({ claimToken: 'claim-1' });
    await expect(outcome).resolves.toEqual({ kind: 'claim', claimToken: 'claim-1' });
  });

  it('a blocked window is refused at once, not after the backstop', async () => {
    browser({ blocked: true });
    await expect(openSignInPopup().go('https://provider.test/authorize')).resolves.toMatchObject({
      kind: 'refused',
      message: expect.stringContaining('blocked'),
    });
  });

  it('cancelled mid sign-in: closes the window, answers null, and ignores a claim that arrives after', async () => {
    const { popup, post, channels } = browser();
    const signIn = openSignInPopup();
    const outcome = signIn.go('https://provider.test/authorize');
    signIn.cancel();
    post({ claimToken: 'late' });
    await expect(outcome).resolves.toBeNull();
    expect(popup.closed).toBe(true);
    expect(channels[0]?.closed).toBe(true);
  });

  it('cancelled while the server is still answering: nothing goes to the provider', async () => {
    const { popup } = browser();
    const signIn = openSignInPopup();
    let answer: (value: { url: string }) => void = () => {};
    const result = runSignIn(signIn, () => new Promise((resolve) => (answer = resolve)));
    signIn.cancel();
    answer({ url: 'https://provider.test/authorize' });
    await expect(result).resolves.toBeNull();
    expect(popup.location.href).toBe('');
  });

  it('closes the window when the server has no sign-in to offer', async () => {
    const { popup } = browser();
    await expect(runSignIn(openSignInPopup(), async () => ({ unavailable: true }))).resolves.toEqual({ kind: 'unavailable' });
    expect(popup.closed).toBe(true);
  });
});
