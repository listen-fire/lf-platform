// Reading a module server's manifest: the fake words server over its wire, a
// raw server for what a real one gets wrong (an answer that is not a manifest,
// one that never comes), and the address rules through a stub resolver.

import http from 'node:http';

import { MANIFEST_PROTOCOL_VERSION } from 'engine-contracts';

import { FAKE_PLUGIN_TOKEN, FAKE_WORDS_PACKAGE, startFakePluginServer, type FakePluginServer } from '../../../../../scripts/dev/fake_plugin_server';
import { publicFetch } from '../../../../../lib/net/public_fetch';
import { readModuleManifest, type ServerAddress } from '../read_server';

const teamId = 'team-1';
const PRODUCTION = { NODE_ENV: 'production' };

let words: FakePluginServer;
let wordsManifest: Record<string, unknown>;
const open: http.Server[] = [];

function addressOf(baseUrl: string, secret = FAKE_PLUGIN_TOKEN): ServerAddress {
  return { baseUrl, authStrategy: { kind: 'bearer' }, secret };
}

/** A raw server that answers every request with `answer`, or holds it. */
async function rawServer(answer: ((res: http.ServerResponse) => void) | 'silent'): Promise<string> {
  const server = http.createServer((_req, res) => {
    if (answer !== 'silent') answer(res);
  });
  open.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('the raw server has no port');
  return `http://127.0.0.1:${address.port}/`;
}

function json(body: unknown, status = 200): (res: http.ServerResponse) => void {
  return (res) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
}

beforeAll(async () => {
  words = await startFakePluginServer();
  const read = await readModuleManifest(addressOf(words.baseUrl), { teamId });
  if (!read.ok) throw new Error(read.failure.message);
  wordsManifest = JSON.parse(JSON.stringify(read.manifest));
});

afterAll(async () => {
  await words.close();
  await Promise.all(
    open.map((server) => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    }),
  );
});

describe('readModuleManifest', () => {
  it('reads the fake words server', async () => {
    const read = await readModuleManifest(addressOf(words.baseUrl), { teamId });
    expect(read).toMatchObject({ ok: true, manifest: { adapterType: 'words', plugins: { package: FAKE_WORDS_PACKAGE } } });
  });

  it('names a refused secret', async () => {
    const read = await readModuleManifest(addressOf(words.baseUrl, 'wrong'), { teamId });
    expect(read).toMatchObject({ ok: false, failure: { kind: 'secret-refused', message: expect.stringContaining('HTTP 401') } });
  });

  it('never puts the secret in a message, even one a header cannot carry', async () => {
    const secret = 'hunter2-line-one\nline-two';
    const read = await readModuleManifest(addressOf(words.baseUrl, secret), { teamId });
    expect(read).toMatchObject({ ok: false, failure: { kind: 'secret-refused', message: expect.stringContaining("can't carry") } });
    expect(JSON.stringify(read)).not.toContain('hunter2');
  });

  it('names a server that answers an error status', async () => {
    const url = await rawServer(json({}, 500));
    expect(await readModuleManifest(addressOf(url), { teamId })).toMatchObject({ ok: false, failure: { kind: 'unreachable' } });
  });

  it('names a server nothing is listening at', async () => {
    const url = await rawServer('silent');
    const closing = open.pop();
    await new Promise((resolve) => closing?.close(resolve));
    const read = await readModuleManifest(addressOf(url), { teamId });
    expect(read).toMatchObject({ ok: false, failure: { kind: 'unreachable', message: expect.stringMatching(/^Couldn't reach the server: /) } });
  });

  describe('the address', () => {
    const server = addressOf('https://words.example.com/');
    const production = (lookup: () => Promise<Array<{ address: string; family: number }>>) =>
      publicFetch({ env: PRODUCTION, lookup, fetch: async () => new Response('{}') });

    it('refuses plain http outside development', async () => {
      const read = await readModuleManifest(
        { ...server, baseUrl: 'http://words.example.com/' },
        { teamId, fetch: production(async () => [{ address: '93.184.216.34', family: 4 }]) },
      );
      expect(read).toMatchObject({ ok: false, failure: { kind: 'address-refused' } });
    });

    it('refuses a name that resolves to a private address', async () => {
      const read = await readModuleManifest(server, { teamId, fetch: production(async () => [{ address: '10.0.0.5', family: 4 }]) });
      expect(read).toMatchObject({ ok: false, failure: { kind: 'address-refused', message: expect.stringContaining('10.0.0.5') } });
    });
  });

  describe('a server that does not answer', () => {
    it('gives up on one that accepts the request and never answers', async () => {
      const url = await rawServer('silent');
      const read = await readModuleManifest(addressOf(url), { teamId, timeoutMs: 100 });
      expect(read).toMatchObject({ ok: false, failure: { kind: 'timed-out', message: expect.stringMatching(/^The server didn't answer within \d+(\.\d+)? seconds\.$/) } });
    });

    it('reads its seconds from the timeout it was given', async () => {
      const url = await rawServer('silent');
      const read = await readModuleManifest(addressOf(url), { teamId, timeoutMs: 1_500 });
      expect(read).toMatchObject({ ok: false, failure: { kind: 'timed-out', message: "The server didn't answer within 1.5 seconds." } });
    });
  });

  describe('an answer that is not a manifest', () => {
    const ask = async (answer: (res: http.ServerResponse) => void) => readModuleManifest(addressOf(await rawServer(answer)), { teamId });
    const manifestOf = (changes: Record<string, unknown>) => json({ ok: true, result: { ...wordsManifest, ...changes } });

    it('names a protocol it cannot read', async () => {
      expect(await ask(manifestOf({ protocolVersion: 3 }))).toMatchObject({ ok: false, failure: { kind: 'version' } });
    });

    it('names an answer that is not JSON', async () => {
      expect(await ask((res) => res.end('<html>hello</html>'))).toMatchObject({ ok: false, failure: { kind: 'malformed' } });
    });

    it('names an answer that is not an envelope', async () => {
      expect(await ask(json(['nope']))).toMatchObject({ ok: false, failure: { kind: 'malformed' } });
    });

    it('names an error envelope', async () => {
      const failure = { ok: false, error: { code: 'nope', message: 'not today', retryable: false } };
      expect(await ask(json(failure))).toMatchObject({ ok: false, failure: { kind: 'malformed', message: expect.stringContaining('not today') } });
    });

    it('names a manifest missing what it must carry', async () => {
      const { adapterType: _dropped, ...without } = wordsManifest;
      expect(await ask(json({ ok: true, result: without }))).toMatchObject({ ok: false, failure: { kind: 'malformed', message: expect.stringContaining('adapterType') } });
    });

    it('refuses a plugin spec member this release does not know, by name', async () => {
      const plugins = wordsManifest.plugins as { package: string; plugins: Array<{ name: string; spec: Record<string, unknown> }> };
      const changed = { ...plugins, plugins: plugins.plugins.map((plugin, at) => (at === 0 ? { ...plugin, spec: { ...plugin.spec, sandboxed: true } } : plugin)) };
      const read = await ask(manifestOf({ plugins: changed }));
      expect(read).toMatchObject({ ok: false, failure: { kind: 'malformed', message: expect.stringContaining('initials.sandboxed') } });
    });

    it('states the protocol version it speaks', () => {
      expect(wordsManifest.protocolVersion).toBe(MANIFEST_PROTOCOL_VERSION);
    });
  });
});
