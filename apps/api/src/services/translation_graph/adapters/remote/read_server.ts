// Asking a module server what it is: its `manifest`, read through the
// platform's public address fetch, and every way that read can fail told in
// words a person can act on. Nothing here stores anything: install and refresh
// decide what the manifest may become.

import { ADAPTER_TEAM_HEADER, METHODS, PROTOCOL_VERSION, RpcResponse, protocolStanding, type WireManifestResultShape } from 'engine-contracts';
import { LANGUAGE_VERSION } from 'movement-lang';
import { authHeader, type AuthStrategy } from 'movement-engine/public/adapter';

import { POLICY_REFUSAL_CODE } from '../../../../lib/net/public_address';
import { RefusedUrl, publicFetch } from '../../../../lib/net/public_fetch';
import { unknownSpecMembers } from './plugin_specs_check';

/** Reading a manifest: a person is waiting at the install dialog. */
export const MANIFEST_READ_TIMEOUT_MS = 10_000;
/** An ordinary plugin call. */
export const PLUGIN_CALL_TIMEOUT_MS = 120_000;
/** A pure plugin asked from a listen's filter, which holds up an arrival. */
export const PURE_PLUGIN_TIMEOUT_MS = 10_000;

export interface ServerAddress {
  baseUrl: string;
  authStrategy: AuthStrategy;
  secret: string;
}

export type ServerReadFailure = {
  kind: 'address-refused' | 'unreachable' | 'timed-out' | 'secret-refused' | 'version' | 'malformed';
  message: string;
};

export type ServerRead = { ok: true; manifest: WireManifestResultShape } | { ok: false; failure: ServerReadFailure };

function failed(kind: ServerReadFailure['kind'], message: string): ServerRead {
  return { ok: false, failure: { kind, message } };
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The policy refusal a connection raised, if `error` or what caused it is
 *  one: the connect time address check surfaces as the cause of "fetch failed". */
function policyRefusalOf(error: unknown): Error | undefined {
  for (let current: unknown = error, depth = 0; current instanceof Error && depth < 5; current = current.cause, depth += 1) {
    if (Reflect.get(current, 'code') === POLICY_REFUSAL_CODE) return current;
  }
  return undefined;
}

function firstIssue(error: { issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }> }): string {
  const [issue] = error.issues;
  if (issue === undefined) return 'it does not match the protocol';
  return issue.path.length > 0 ? `${issue.path.map(String).join('.')}: ${issue.message}` : issue.message;
}

/** Ask the server at `server.baseUrl` for its manifest. */
export async function readModuleManifest(
  server: ServerAddress,
  options: { teamId: string; fetch?: typeof fetch; timeoutMs?: number },
): Promise<ServerRead> {
  const timeoutMs = options.timeoutMs ?? MANIFEST_READ_TIMEOUT_MS;
  const signal = AbortSignal.timeout(timeoutMs);
  const send = options.fetch ?? publicFetch();

  // Built before sending: when a header value is invalid, the runtime's own
  // error quotes the whole value, which here is the secret.
  let headers: Headers;
  try {
    headers = new Headers({
      'content-type': 'application/json',
      [ADAPTER_TEAM_HEADER]: options.teamId,
      ...authHeader(server.authStrategy, server.secret),
    });
  } catch {
    return failed('secret-refused', "The secret has characters a request header can't carry, such as a line break. Paste it again without them.");
  }

  let body: unknown;
  try {
    const response = await send(server.baseUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ protocolVersion: PROTOCOL_VERSION, method: 'manifest', cacheScopeId: '<none>', params: {} }),
      signal,
    });
    if (response.status === 401 || response.status === 403) {
      await response.body?.cancel();
      return failed(
        'secret-refused',
        `The server refused the secret (HTTP ${response.status}). Check the secret, and under Advanced how the server checks it.`,
      );
    }
    if (!response.ok) {
      await response.body?.cancel();
      return failed('unreachable', `Couldn't reach the server: it answered HTTP ${response.status}.`);
    }
    try {
      body = await response.json();
    } catch (error) {
      if (signal.aborted) throw error;
      return failed('malformed', "The server's answer isn't a module manifest: it isn't JSON.");
    }
  } catch (error) {
    if (signal.aborted) return failed('timed-out', `The server didn't answer within ${timeoutMs / 1000} seconds.`);
    if (error instanceof RefusedUrl) return failed('address-refused', error.message);
    const refusal = policyRefusalOf(error);
    if (refusal !== undefined) return failed('address-refused', refusal.message);
    return failed('unreachable', `Couldn't reach the server: ${describe(error).split(server.secret).join('[secret]')}`);
  }

  const envelope = RpcResponse.safeParse(body);
  if (!envelope.success) return failed('malformed', `The server's answer isn't a module manifest: ${firstIssue(envelope.error)}`);
  if (!envelope.data.ok) {
    return failed('malformed', `The server's answer isn't a module manifest: it answered an error, "${envelope.data.error.message}".`);
  }

  const raw = envelope.data.result;
  const standing = protocolStanding(raw, { host: { name: '@listen-fire/engine', version: LANGUAGE_VERSION } });
  if (!standing.ok) return failed('version', standing.message);

  const parsed = METHODS.manifest.result.safeParse(raw);
  if (!parsed.success) return failed('malformed', `The server's answer isn't a module manifest: ${firstIssue(parsed.error)}`);

  // The wire schema drops a spec member it does not know, so the manifest it
  // returns would look fine while a plugin lost part of what it declared.
  const unknown = unknownSpecMembers(raw);
  if (unknown.length > 0) {
    return failed('malformed', `This release can't read the plugin specs: ${unknown.join(', ')} ${unknown.length === 1 ? 'is' : 'are'} not something a plugin spec declares here.`);
  }
  return { ok: true, manifest: parsed.data };
}
