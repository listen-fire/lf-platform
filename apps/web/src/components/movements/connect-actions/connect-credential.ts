// The `connect-credential` connect-action handler.
//
// Runs a service's sign-in for an integration's credential — the same one the
// credential form runs — but triggered from the chat affordance. The agent's
// offerCredentialConnect tool emits a suggestedAction with connectAction
// { kind: 'connect-credential', adapter, serviceType }; panel.tsx dispatches
// it here. On success the credential is stored and the catalog refreshed, and
// the panel sends a follow-up so the agent resumes.
//
//   credentials.startSignIn({ service }) -> the sign-in popup
//   -> BroadcastChannel('listen-fire-oauth') yields { claimToken }
//   -> credentials.create({ service, name, use, entry: claim }) claims and
//      stores it, with who may use it, asked of the person before the popup opens.

import { openSignInPopup, runSignIn } from '@/components/credentials/sign-in-popup';

import { registerConnectActionHandler, type ConnectActionContext } from './registry';

async function connectCredentialHandler(ctx: ConnectActionContext): Promise<void> {
  const serviceType = ctx.serviceType;
  if (!serviceType) {
    throw new Error('connect-credential needs a serviceType.');
  }
  // The service as this deployment connects it: only one it signs in to has a sign-in to run.
  const offered = await ctx.client.views.credentials.services.query();
  const service = offered.find(
    (candidate) => candidate.how === 'sign-in' && candidate.ref.kind === 'type' && candidate.ref.type === serviceType,
  )?.ref;
  if (service === undefined || service.kind !== 'type') {
    throw new Error(`No sign-in for ${serviceType} on this server.`);
  }
  // Asked before anything opens: declining creates nothing.
  const use = await ctx.chooseUse();
  if (use === null) return;

  // Opened straight after the person's answer, before the server is asked, so the browser lets it open.
  const popup = openSignInPopup();
  const result = await runSignIn(popup, () => ctx.client.views.credentials.startSignIn.mutate({ service }));
  if (result === null) return; // popup closed without completing
  // Fail rather than resolve on anything but a claim: a silent resolve makes
  // the panel announce a connection that never happened.
  switch (result.kind) {
    case 'claim':
      break;
    // No sign-in app is registered for the service here.
    case 'unavailable':
      throw new Error(`No sign-in for ${serviceType} on this server.`);
    case 'refused':
      throw new Error(result.message);
    // Only a module's sign-in reports this, and a built-in type has none.
    case 'connected':
      throw new Error(`The ${serviceType} sign-in answered as a module's.`);
    default: {
      const unreachable: never = result;
      return unreachable;
    }
  }

  await ctx.client.views.credentials.create.mutate({
    service,
    name: ctx.adapter,
    use,
    entry: { kind: 'claim', claimToken: result.claimToken },
  });

  ctx.refreshInstance({
    adapter: ctx.adapter,
    ...(ctx.credential !== undefined ? { credential: ctx.credential } : {}),
  });
}

registerConnectActionHandler('connect-credential', connectCredentialHandler);
