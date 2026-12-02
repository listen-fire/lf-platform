// The Credentials page's facts against a real DB: each row's five facts, what
// one credential holds, and the two cases a read must survive: a shell row (no
// stored secret) and a locked row (an admin may see it but not use it).

import { randomUUID } from 'node:crypto';

import type { Access } from 'principal';

import type { TeamId } from '../../../generated/kysely/core/Team';
import type { UserId } from '../../../generated/kysely/core/User';
import type { ExternalServiceCredentialsId } from '../../../generated/kysely/automations/ExternalServiceCredentials';
import type { Grantee } from '../../access/statement';
import ExternalServiceType from '../../../generated/kysely/automations/ExternalServiceType';
import { getAutomationsQb, getCoreQb } from '../../../lib/kysely';
import { encryptToken } from '../../../lib/credentials';
import { apiBaseUrl } from '../../../lib/api_base_url';
import { GMAIL_APP_ID, SLACK_APP_ID } from '../app_id';
import { StatementStore } from '../../access/statement';
import { Context } from '../../context';
import { userPrincipal } from '../../principal';
import { ProvisioningService } from '../../provisioning';
import { upsertRemoteAdapter } from '../../translation_graph/adapters/remote/store';
import { cleanupTeam } from '../../../test/harness/cleanup';

// The lifecycle hooks call third-party APIs and are not the subject here.
jest.mock('../credential_lifecycle', () => ({
  credentialLifecycle: () => undefined,
}));

import { persistCredential } from '../persist_credential';
import { credentialDetail, credentialRows } from '../credential_facts';

const AFFINITY_KEY = `aff-secret-${randomUUID()}`;

let teamId: TeamId;
type Person = { userId: UserId; username: string; access: Access };

let admin: Person;
let member: Person;

async function makeUser(access: Access): Promise<Person> {
  const username = `cred-${randomUUID().slice(0, 8)}`;
  const { userId } = await ProvisioningService.provisionUser({ teamId, email: `${username}@example.com`, username, access });
  return { userId, username, access };
}

function as<T>(person: Person, fn: () => Promise<T>): Promise<T> {
  const ctx = new Context();
  ctx.bindPrincipal(userPrincipal({ userId: person.userId, teamId, access: person.access }));
  return ctx.runAsync(fn);
}

function add(input: { name: string; type: ExternalServiceType; credentials: unknown; use: readonly Grantee[]; appId?: string; declaredCredential?: string }) {
  return persistCredential({ teamId, userId: admin.userId, ...input });
}

/** An Affinity row stored directly: with no secret (a shell), or sealed by `seal` given its id. */
async function addShell(name: string, seal?: (id: string) => Promise<Buffer>): Promise<string> {
  const id = randomUUID() as ExternalServiceCredentialsId;
  const credentials = seal === undefined ? null : await seal(id);
  await getAutomationsQb(['external_service_credentials'])
    .insertInto('external_service_credentials')
    .values({ id, team_id: teamId, type: ExternalServiceType.AFFINITY, name, credentials })
    .execute();
  await StatementStore.replaceGrants({ thing: 'connection', id }, { teamId, verb: 'use', grantees: [{ kind: 'team' }] });
  return id;
}

beforeAll(async () => {
  teamId = randomUUID() as TeamId;
  await getCoreQb(['team'])
    .insertInto('team')
    .values({ id: teamId, name: `facts-${teamId.slice(0, 8)}` })
    .execute();
  admin = await makeUser('admin');
  member = await makeUser('write');
});

afterAll(async () => {
  await getAutomationsQb(['telegram_identity']).deleteFrom('telegram_identity').where('team_id', '=', teamId).execute();
  await cleanupTeam(teamId);
});

describe('credential facts', () => {
  it('list shows the five facts', async () => {
    const id = await add({ name: 'affinity_main', type: ExternalServiceType.AFFINITY, credentials: { apiKey: AFFINITY_KEY }, use: [{ kind: 'team' }] });
    const row = (await as(admin, () => credentialRows(teamId))).find((r) => r.id === id);
    expect(row).toMatchObject({
      name: 'affinity_main',
      system: 'Affinity',
      how: 'key',
      identity: null,
      setBy: { kind: 'person', name: admin.username },
      users: { kind: 'team' },
      locked: false,
    });
    expect(Number.isNaN(Date.parse(row?.setAt ?? ''))).toBe(false);
  });

  it('secret values never leave', async () => {
    const id = await add({ name: 'affinity_secret', type: ExternalServiceType.AFFINITY, credentials: { apiKey: AFFINITY_KEY }, use: [{ kind: 'team' }] });
    const detail = await as(admin, () => credentialDetail(teamId, id));
    expect(detail?.fields).toEqual([{ name: 'apiKey', label: 'API key', secret: true }]);
    expect(detail?.fields[0]).not.toHaveProperty('value');
    expect(detail?.status).toBeNull();
    expect(detail?.actions).toEqual(['replace-key', 'delete']);
    expect(JSON.stringify(detail)).not.toContain(AFFINITY_KEY);
  });

  it('non-secret module field shows its value', async () => {
    await upsertRemoteAdapter({
      teamId,
      manifest: {
        protocolVersion: 2,
        adapterType: 'acme_crm',
        baseUrl: 'https://adapter.example.com/rpc',
        authStrategy: { kind: 'bearer' },
        supportedTriggers: [],
        runtimeCapabilities: { traversal: { incoming: false, edgeProperties: false }, resources: false },
        methods: ['manifest'],
        credentials: [{ name: 'main', kind: 'static', fields: [{ name: 'workspace', secret: false }, { name: 'token' }] }],
      },
    });
    const id = await add({
      name: 'acme_main',
      type: ExternalServiceType.REMOTE,
      credentials: { workspace: 'ws_1', token: 'acme-token-secret' },
      use: [{ kind: 'team' }],
      appId: 'acme_crm',
      declaredCredential: 'main',
    });
    const row = (await as(admin, () => credentialRows(teamId))).find((r) => r.id === id);
    expect(row).toMatchObject({ system: 'Acme CRM', icon: { letter: 'A' }, how: 'key', identity: 'ws_1' });
    const detail = await as(admin, () => credentialDetail(teamId, id));
    expect(detail?.fields).toEqual([
      { name: 'workspace', label: 'workspace', secret: false, value: 'ws_1' },
      { name: 'token', label: 'token', secret: true },
    ]);
    expect(detail?.actions).toEqual(['edit', 'delete']);
    expect(JSON.stringify(detail)).not.toContain('acme-token-secret');
  });

  it('a module field holding a web address is shown without its query, fragment or sign-in part', async () => {
    await upsertRemoteAdapter({
      teamId,
      manifest: {
        protocolVersion: 2,
        adapterType: 'url_crm',
        baseUrl: 'https://adapter.example.com/rpc',
        authStrategy: { kind: 'bearer' },
        supportedTriggers: [],
        runtimeCapabilities: { traversal: { incoming: false, edgeProperties: false }, resources: false },
        methods: ['manifest'],
        credentials: [{ name: 'main', kind: 'static', fields: [{ name: 'endpoint', secret: false }, { name: 'token' }] }],
      },
    });
    const id = await add({
      name: 'url_crm_main',
      type: ExternalServiceType.REMOTE,
      credentials: { endpoint: 'https://me:pw@crm.example.com/api?key=url-key-secret#part', token: 't' },
      use: [{ kind: 'team' }],
      appId: 'url_crm',
      declaredCredential: 'main',
    });
    const row = (await as(admin, () => credentialRows(teamId))).find((r) => r.id === id);
    expect(row?.identity).toBe('https://crm.example.com/api');
    const detail = await as(admin, () => credentialDetail(teamId, id));
    expect(detail?.fields[0]).toEqual({ name: 'endpoint', label: 'endpoint', secret: false, value: 'https://crm.example.com/api' });
    expect(JSON.stringify(detail)).not.toContain('url-key-secret');
  });

  it('shell row still lists', async () => {
    const id = await addShell('affinity_migrated');
    const row = (await as(admin, () => credentialRows(teamId))).find((r) => r.id === id);
    expect(row).toMatchObject({ system: 'Affinity', how: 'key', identity: null, setBy: { kind: 'listen-fire' } });
    const detail = await as(admin, () => credentialDetail(teamId, id));
    expect(detail?.status).toBe('needs-reconnect');
    expect(detail?.fields).toEqual([{ name: 'apiKey', label: 'API key', secret: true }]);
    expect(detail?.actions).toEqual(['replace-key', 'delete']);
  });

  it('locked detail hides contents', async () => {
    const id = await add({
      name: 'mcp_private',
      type: ExternalServiceType.MCP,
      credentials: { url: 'https://mcp.example.com/mcp', token: 'mcp-token-secret' },
      use: [{ kind: 'user', userId: member.userId }],
    });
    const row = (await as(admin, () => credentialRows(teamId))).find((r) => r.id === id);
    expect(row).toMatchObject({ locked: true, identity: null, users: { kind: 'not-you' } });
    const detail = await as(admin, () => credentialDetail(teamId, id));
    expect(detail).toMatchObject({
      locked: true,
      identity: null,
      fields: [],
      programLines: [],
      permissions: null,
      status: null,
      actions: [],
      service: null,
      usedBy: { automations: [], movements: [] },
    });
    expect(JSON.stringify(detail)).not.toContain('mcp.example.com');

    // The one who may use it sees what it holds.
    const theirs = await as(member, () => credentialDetail(teamId, id));
    expect(theirs).toMatchObject({ locked: false, identity: 'mcp.example.com', users: { kind: 'only-you' } });
  });

  it('a member who may not use a credential is shown no such credential', async () => {
    const id = await add({
      name: 'affinity_admins',
      type: ExternalServiceType.AFFINITY,
      credentials: { apiKey: AFFINITY_KEY },
      use: [{ kind: 'user', userId: admin.userId }],
    });
    expect((await as(member, () => credentialRows(teamId))).some((r) => r.id === id)).toBe(false);
    expect(await as(member, () => credentialDetail(teamId, id))).toBeUndefined();
    expect(await as(member, () => credentialDetail(teamId, 'not-a-uuid'))).toBeUndefined();
  });

  it('only you, and named people', async () => {
    const mine = await add({
      name: 'affinity_mine',
      type: ExternalServiceType.AFFINITY,
      credentials: { apiKey: AFFINITY_KEY },
      use: [{ kind: 'user', userId: admin.userId }],
    });
    const shared = await add({
      name: 'affinity_pair',
      type: ExternalServiceType.AFFINITY,
      credentials: { apiKey: AFFINITY_KEY },
      use: [
        { kind: 'user', userId: admin.userId },
        { kind: 'user', userId: member.userId },
      ],
    });
    const rows = await as(admin, () => credentialRows(teamId));
    expect(rows.find((r) => r.id === mine)?.users).toEqual({ kind: 'only-you' });
    expect(rows.find((r) => r.id === shared)?.users).toEqual({
      kind: 'people',
      names: [admin.username, member.username].sort(),
    });
  });

  it('the shared Telegram bot says whether the viewer has linked their account', async () => {
    const id = await add({ name: 'telegram', type: ExternalServiceType.TELEGRAM, credentials: {}, use: [{ kind: 'team' }] });
    expect(await as(admin, () => credentialDetail(teamId, id))).toMatchObject({
      how: 'shared-bot',
      actions: ['link-telegram', 'delete'],
      telegram: { teamBotConnected: true, yourAccount: null },
    });
    await getAutomationsQb(['telegram_identity'])
      .insertInto('telegram_identity')
      .values({ team_id: teamId, telegram_user_id: `tg-${randomUUID().slice(0, 8)}`, email: `${admin.username}@example.com` })
      .execute();
    expect((await as(admin, () => credentialDetail(teamId, id)))?.telegram).toEqual({ teamBotConnected: true, yourAccount: 'Linked' });
    expect((await as(member, () => credentialDetail(teamId, id)))?.telegram).toEqual({ teamBotConnected: true, yourAccount: null });
  });

  it('one row the server cannot open lists like a shell, and the list keeps the rest', async () => {
    const readable = await add({ name: 'affinity_readable', type: ExternalServiceType.AFFINITY, credentials: { apiKey: AFFINITY_KEY }, use: [{ kind: 'team' }] });
    const notJson = await addShell('affinity_not_json', (id) => encryptToken('not json at all', id));
    // Sealed for another row's id, so this row's own id cannot open it.
    const elsewhere = await addShell('affinity_elsewhere', () => encryptToken(JSON.stringify({ apiKey: AFFINITY_KEY }), randomUUID()));
    const rows = await as(admin, () => credentialRows(teamId));
    expect(rows.find((r) => r.id === readable)).toBeDefined();
    for (const id of [notJson, elsewhere]) {
      expect(rows.find((r) => r.id === id)).toMatchObject({ identity: null, how: 'key' });
      const detail = await as(admin, () => credentialDetail(teamId, id));
      expect(detail).toMatchObject({ status: 'needs-reconnect', actions: ['replace-key', 'delete'] });
    }
  });

  it('an MCP URL is shown without its query or sign-in part', async () => {
    const id = await add({
      name: 'mcp_keyed',
      type: ExternalServiceType.MCP,
      credentials: { url: 'https://u:p@mcp.example.com/mcp?key=abc', token: 'mcp-token-secret' },
      use: [{ kind: 'team' }],
    });
    const detail = await as(admin, () => credentialDetail(teamId, id));
    expect(detail?.identity).toBe('mcp.example.com');
    expect(detail?.fields).toContainEqual({ name: 'url', label: expect.any(String), secret: false, value: 'https://mcp.example.com/mcp' });
    expect(JSON.stringify(detail)).not.toContain('abc');
    expect(JSON.stringify(detail)).not.toContain('u:p');
  });

  it('a credential Listen-Fire made shows its endpoint, its own or this deployment\'s, and never its key', async () => {
    const rebased = await add({
      name: 'valuations_elsewhere',
      type: ExternalServiceType.NATIVE_VALUATIONS,
      credentials: { apiKey: 'lf-made-key-secret', apiKeyId: 'key-1', baseUrl: 'https://lf.example.com' },
      use: [{ kind: 'team' }],
    });
    const own = await add({
      name: 'valuations_here',
      type: ExternalServiceType.NATIVE_VALUATIONS,
      credentials: { apiKey: 'lf-made-key-secret', apiKeyId: 'key-2' },
      use: [{ kind: 'team' }],
    });
    const elsewhere = await as(admin, () => credentialDetail(teamId, rebased));
    const here = await as(admin, () => credentialDetail(teamId, own));
    expect(elsewhere).toMatchObject({ how: 'made-by-listen-fire' });
    expect(elsewhere?.fields).toEqual([{ name: 'baseUrl', label: 'Endpoint', secret: false, value: 'https://lf.example.com' }]);
    expect(here?.fields).toEqual([{ name: 'baseUrl', label: 'Endpoint', secret: false, value: apiBaseUrl() }]);
    // Where it lives can be edited; its key cannot be typed or replaced.
    expect(elsewhere?.actions).toEqual(['edit', 'delete']);
    for (const detail of [elsewhere, here]) {
      expect(JSON.stringify(detail)).not.toContain('lf-made-key-secret');
      expect(JSON.stringify(detail)).not.toContain('key-1');
    }
  });

  it('a delegated Gmail mailbox connects by its address, shown as a value', async () => {
    const id = await add({
      name: 'gmail_desk',
      type: ExternalServiceType.GOOGLE_GMAIL,
      credentials: { mailbox: 'desk@example.com' },
      use: [{ kind: 'team' }],
      appId: GMAIL_APP_ID.delegatedMailbox,
    });
    const detail = await as(admin, () => credentialDetail(teamId, id));
    expect(detail).toMatchObject({ system: 'Gmail', how: 'key', identity: 'desk@example.com', status: null, permissions: null });
    expect(detail?.fields).toEqual([{ name: 'mailbox', label: 'Mailbox address', secret: false, value: 'desk@example.com' }]);
    expect(detail?.actions).toEqual(['edit', 'delete']);
    // Edit builds its form from the way this mailbox was connected, whatever this deployment does now.
    expect(detail?.service).toMatchObject({ how: 'key', fields: [expect.objectContaining({ name: 'mailbox' })] });
  });

  it('a row from a way nothing reads any more needs reconnecting: the retired Gmail sign-in, the legacy Slack app', async () => {
    const gmail = await add({
      name: 'gmail_retired',
      appId: GMAIL_APP_ID.legacySignIn,
      type: ExternalServiceType.GOOGLE_GMAIL,
      credentials: { accessToken: 'old', refreshToken: 'old' },
      use: [{ kind: 'team' }],
    });
    const slack = await add({
      name: 'slack_legacy',
      appId: SLACK_APP_ID.legacy,
      type: ExternalServiceType.SLACK,
      credentials: { accessToken: 'xoxb-old' },
      use: [{ kind: 'team' }],
    });
    for (const id of [gmail, slack]) {
      expect(await as(admin, () => credentialDetail(teamId, id))).toMatchObject({
        how: 'sign-in',
        status: 'needs-reconnect',
        actions: ['reconnect', 'delete'],
      });
    }
  });

  it('Gmail shows its mailbox and what the sign-in granted', async () => {
    const id = await add({
      name: 'gmail_ops',
      appId: GMAIL_APP_ID.oauthMailbox,
      type: ExternalServiceType.GOOGLE_GMAIL,
      credentials: {
        mailbox: 'ops@example.com',
        accessToken: 'gmail-access-secret',
        refreshToken: 'gmail-refresh-secret',
        expiresAt: 0,
        grantedScopes: [
          'https://www.googleapis.com/auth/gmail.readonly',
          'https://www.googleapis.com/auth/gmail.send',
          'openid',
        ],
      },
      use: [{ kind: 'team' }],
    });
    const detail = await as(admin, () => credentialDetail(teamId, id));
    expect(detail).toMatchObject({
      system: 'Gmail',
      how: 'sign-in',
      status: 'signed-in',
      identity: 'ops@example.com',
      permissions: ['read', 'send'],
      actions: ['reconnect', 'delete'],
    });
    expect(JSON.stringify(detail)).not.toContain('gmail-refresh-secret');
    expect(JSON.stringify(detail)).not.toContain('gmail-access-secret');
  });
});
