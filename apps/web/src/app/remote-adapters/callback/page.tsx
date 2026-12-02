'use client';

import { useEffect, useRef } from 'react';

import { SIGN_IN_CHANNEL } from '@/components/credentials/sign-in-popup';

// The provider sends the member back here, and the API completes the sign-in
// and sends them back here again, naming the credential it stored or why it
// stored none. That outcome goes to the credential form that opened this
// popup, as every other sign-in's does.
export default function RemoteAdapterCallback() {
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const params = new URLSearchParams(window.location.search);
    const connected = params.get('connected');
    const error = params.get('error');

    // The provider's visit carries the attempt's state, even when it says
    // `error` (access refused); only the API's answer comes back without one.
    if (params.has('state')) {
      const url = new URL('/api/public/auth/remote_adapter/callback', window.location.origin);
      url.search = window.location.search;
      window.location.href = url.toString();
    } else {
      const ch = new BroadcastChannel(SIGN_IN_CHANNEL);
      ch.postMessage(connected !== null ? { connected } : { error: error ?? 'The sign-in could not be completed.' });
      ch.close();
      window.close();
      // A window the page did not open cannot be closed by it: one reached
      // some other way goes on to the Credentials page instead.
      setTimeout(() => window.location.replace('/credentials'), 500);
    }
  }, []);

  return <div className="flex h-screen items-center justify-center text-sm text-gray-400">Connecting...</div>;
}
