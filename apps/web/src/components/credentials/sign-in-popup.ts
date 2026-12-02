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

const BLOCKED: SignInOutcome = {
  kind: 'refused',
  message: 'The sign-in window was blocked. Allow pop-ups for this site and try again.',
};

/** A sign-in window, opened before its address is known. */
export interface SignInPopup {
  /** Send the window to the provider and resolve with what its callback page
   *  sends back; null if the person closes it, it times out, or it is cancelled. */
  go(url: string): Promise<SignInOutcome | null>;
  /** Give up on the sign-in: close the window and settle with null. */
  cancel(): void;
}

/**
 * Open the sign-in window now, blank. A browser opens a window only in answer
 * to a click, and the address comes from the server a moment later, by which
 * time some browsers (Safari) no longer count the click; so the click opens
 * it and `go` sends it on. A window the browser refused settles at once.
 */
export function openSignInPopup(): SignInPopup {
  const popup = window.open('', '_blank');
  // Cut while the blank window is still this origin's: the provider's page it
  // goes on to must not be able to steer this tab.
  if (popup !== null) popup.opener = null;
  let finish: ((value: SignInOutcome | null) => void) | undefined;
  let settled = false;

  const settleWith = (value: SignInOutcome | null) => {
    if (settled) return;
    settled = true;
    finish?.(value);
  };

  return {
    go(url) {
      if (settled) return Promise.resolve(null);
      if (popup === null) {
        settled = true;
        return Promise.resolve(BLOCKED);
      }
      return new Promise((resolve) => {
        const ch = new BroadcastChannel(SIGN_IN_CHANNEL);
        // Nothing is broadcast if the window is closed before the sign-in finishes.
        const pollId = setInterval(() => {
          if (popup.closed) settleWith(null);
        }, 500);
        const timeoutId = setTimeout(() => settleWith(null), 5 * 60_000);
        finish = (value) => {
          ch.close();
          clearInterval(pollId);
          clearTimeout(timeoutId);
          resolve(value);
        };
        ch.onmessage = (event: MessageEvent) => {
          const outcome = signInOutcome(event.data);
          if (outcome !== null) settleWith(outcome);
        };
        popup.location.href = url;
      });
    },
    cancel() {
      popup?.close();
      settleWith(null);
    },
  };
}

export type SignInResult = SignInOutcome | { kind: 'unavailable' };

/**
 * One sign-in in a window the click already opened: ask the server where to
 * go (`start`), send the window there, and answer what came back. Null when
 * nothing is to be done: `start` declined, the person closed the window, or
 * the sign-in was cancelled, before or after the server answered.
 */
export async function runSignIn(
  popup: SignInPopup,
  start: () => Promise<{ url: string } | { unavailable: true } | null>,
): Promise<SignInResult | null> {
  let started: Awaited<ReturnType<typeof start>>;
  try {
    started = await start();
  } catch (cause) {
    popup.cancel();
    throw cause;
  }
  if (started === null) {
    popup.cancel();
    return null;
  }
  if (!('url' in started)) {
    popup.cancel();
    return { kind: 'unavailable' };
  }
  return popup.go(started.url);
}
