import { AIRTABLE_MANIFEST } from '@listen-fire/airtable/manifest';
import { NATIVE_VALUATIONS_MANIFEST } from '@listen-fire/native-valuations/manifest';
import { builtinModuleManifest, builtinModulePackage, BUILTIN_MODULES, KG_PLATFORM_MANIFEST } from '../translation_graph/adapters/builtin_modules';
import { bundledAdapterUsable, bundledPluginUsable, builtInChannelUsable } from '../usable_built_ins';

const emailSlug = Object.keys(BUILTIN_MODULES).find((slug) => builtinModulePackage(slug) === '@lf/email');
const emailManifest = emailSlug === undefined ? undefined : builtinModuleManifest(emailSlug);

describe('builtInChannelUsable', () => {
  it('email: production with Resend is usable', () =>
    expect(builtInChannelUsable('email', { NODE_ENV: 'production', OUTBOUND_EMAIL_FROM: 'a@b.c', RESEND_API_KEY: 'k' })).toBe(true));
  it('email: production with no provider is hidden', () =>
    expect(builtInChannelUsable('email', { NODE_ENV: 'production', OUTBOUND_EMAIL_FROM: 'a@b.c' })).toBe(false));
  it('email: development counts the fake', () => expect(builtInChannelUsable('email', { NODE_ENV: 'development' })).toBe(true));
  it('whatsapp: needs the Meta access token and phone number id', () => {
    expect(builtInChannelUsable('whatsapp', { WHATSAPP_ACCESS_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1' })).toBe(true);
    expect(builtInChannelUsable('whatsapp', { WHATSAPP_ACCESS_TOKEN: 't', TWILIO_NUMBER: '+1' })).toBe(false);
  });
});

describe('bundledAdapterUsable', () => {
  it('hides a sign in adapter whose app is unregistered and has no pasted key form', () =>
    expect(bundledAdapterUsable(AIRTABLE_MANIFEST, {})).toBe(false));
  it('keeps it once the app is registered', () =>
    expect(bundledAdapterUsable(AIRTABLE_MANIFEST, { AIRTABLE_CLIENT_ID: 'id', AIRTABLE_CLIENT_SECRET: 's' })).toBe(true));
  it('follows the email channel for the @lf/email adapter', () => {
    if (emailManifest === undefined) throw new Error('no @lf/email manifest');
    expect(bundledAdapterUsable(emailManifest, { NODE_ENV: 'production' })).toBe(false);
  });
});

describe('bundledAdapterUsable: products', () => {
  it('hides the knowledge graph unless the knowledge product runs', () => {
    expect(bundledAdapterUsable(KG_PLATFORM_MANIFEST, { LISTEN_FIRE_PRODUCTS: 'core,automations' })).toBe(false);
    expect(bundledAdapterUsable(KG_PLATFORM_MANIFEST, { LISTEN_FIRE_PRODUCTS: 'core,automations,knowledge' })).toBe(true);
  });
  it('hides valuations unless the valuations product runs', () =>
    expect(bundledAdapterUsable(NATIVE_VALUATIONS_MANIFEST, { LISTEN_FIRE_PRODUCTS: 'core,automations' })).toBe(false));
  it('keeps the knowledge graph on the composed deployment', () => expect(bundledAdapterUsable(KG_PLATFORM_MANIFEST, {})).toBe(true));
});

describe('bundledPluginUsable', () => {
  it('hides linkedin enrichment without a web search provider', () =>
    expect(bundledPluginUsable('@lf/web/linkedin_enrichment', { WEB_SEARCH_PROVIDER: 'google' })).toBe(false));
  it('keeps linkedin enrichment with Google search configured', () =>
    expect(bundledPluginUsable('@lf/web/linkedin_enrichment', { GOOGLE_CUSTOM_SEARCH_API_KEY: 'k', GOOGLE_CX: 'c' })).toBe(true));
  it('reads an invalid provider as not configured', () =>
    expect(bundledPluginUsable('@lf/web/linkedin_enrichment', { WEB_SEARCH_PROVIDER: 'bing' })).toBe(false));
  it('keeps research, which needs only the model provider', () => expect(bundledPluginUsable('@lf/web/research', {})).toBe(true));
});
