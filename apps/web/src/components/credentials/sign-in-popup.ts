// The sign-in popup, and the one message its callback page sends back. Every
// provider's callback page posts on BroadcastChannel('listen-fire-oauth'):
//   - a built-in sign-in posts `{ claimToken }`, which `create` or `change` claims;
//   - a module's sign-in stores its credential itself, and posts `{ connected }`
//     with the credential's name, or `{ error }` with why it stored nothing.

export const SIGN_IN_CHANNEL = 'listen-fire-oauth';

export type SignInOutcome =
  | { kind: 'claim'; claimToken: string }
  | { kind: 'connected'; name: string }
  | { kind: 'refused'; message: string };

function textAt(data: object, key: string): string | null {
  const value: unknown = Reflect.get(data, key);
  return typeof value === 'string' && value !== '' ? value : null;
}

/** What a message on the channel says, or null for anything else. */
export function signInOutcome(data: unknown): SignInOutcome | null {
  if (typeof data !== 'object' || data === null) return null;
  const claimToken = textAt(data, 'claimToken');
  if (claimToken !== null) return { kind: 'claim', claimToken };
  const connected = textAt(data, 'connected');
  if (connected !== null) return { kind: 'connected', name: connected };
  const error = textAt(data, 'error');
  if (error !== null) return { kind: 'refused', message: error };
  return null;
}

/** Open the sign-in popup and resolve with what its callback page sends back,
 *  or null if the person abandons the popup or it times out, so nothing waits
 *  forever on a sign-in that will not finish. */
export function awaitSignIn(url: string): Promise<SignInOutcome | null> {
  return new Promise((resolve) => {
    const ch = new BroadcastChannel(SIGN_IN_CHANNEL);
    let settled = false;
    let pollId: ReturnType<typeof setInterval> | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const settle = (value: SignInOutcome | null) => {
      if (settled) return;
      settled = true;
      ch.close();
      if (pollId !== undefined) clearInterval(pollId);
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      resolve(value);
    };

    ch.onmessage = (event: MessageEvent) => {
      const outcome = signInOutcome(event.data);
      if (outcome !== null) settle(outcome);
    };

    const popup = window.open(url, '_blank');
    // Nothing is broadcast if the popup is closed before the sign-in finishes.
    if (popup) {
      pollId = setInterval(() => {
        if (popup.closed) settle(null);
      }, 500);
    }
    timeoutId = setTimeout(() => settle(null), 5 * 60_000);
  });
}
