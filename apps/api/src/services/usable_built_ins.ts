// Which of the deployment's built-ins a team could actually make work. A
// built-in whose provider this deployment has not set up would be listed and
// then fail on first use, so every surface that lists built-ins asks here
// first. Each answer reads the environment it is given on every call, so a
// test can state the deployment it asks about.

import { chooseOutboundEmailProvider } from '@listen-fire/email';
import { NATIVE_VALUATIONS_MANIFEST } from '@listen-fire/native-valuations/manifest';
import type { AdapterManifest } from 'movement-engine/public/adapter';
import {
  BUNDLED_PLUGINS_PACKAGE,
  LINKEDIN_ENRICHMENT_PLUGIN,
  LINKEDIN_RESEARCH_PLUGIN,
  WEB_RESEARCH_PLUGIN,
  pluginProgramName,
} from 'movement-engine/public/plugins';
import { pluginKey } from 'movement-lang';

import { compose, type Product } from '../products';
import { BUILTIN_MODULES, KG_PLATFORM_MANIFEST } from './translation_graph/adapters/builtin_modules';
import { credentialTypeOf } from './translation_graph/adapters/credential_type';
import { isKeyEntryConnectable } from './credentials/connect_form_spec';
import { missingBrightDataSerpVars, resolveWebSearchProvider } from './web_search';
import type { BuiltInChannelName } from './credentials/credential_facts';

function present(env: NodeJS.ProcessEnv, name: string): boolean {
  return (env[name] ?? '').trim() !== '';
}

export function builtInChannelUsable(channel: BuiltInChannelName, env: NodeJS.ProcessEnv = process.env): boolean {
  switch (channel) {
    case 'email':
      return chooseOutboundEmailProvider(env) !== 'unconfigured';
    // No development exception: the shared number is a Meta app, which only a
    // real access token and phone number id stand up.
    case 'whatsapp':
      return present(env, 'WHATSAPP_ACCESS_TOKEN') && present(env, 'WHATSAPP_PHONE_NUMBER_ID');
    default:
      return channel satisfies never;
  }
}

const CHANNEL_OF_PACKAGE: Readonly<Record<string, BuiltInChannelName>> = {
  '@lf/email': 'email',
  '@lf/whatsapp': 'whatsapp',
};

// An adapter that fronts a product of this platform is no use where that
// product does not run.
const PRODUCT_OF_ADAPTER: Readonly<Record<string, Product>> = {
  [KG_PLATFORM_MANIFEST.adapterType]: 'knowledge',
  [NATIVE_VALUATIONS_MANIFEST.adapterType]: 'valuations',
};

export function bundledAdapterUsable(manifest: AdapterManifest, env: NodeJS.ProcessEnv = process.env): boolean {
  const product = PRODUCT_OF_ADAPTER[manifest.adapterType];
  // compose, not mounts(): mounts memoizes per process, and this answers for the env it is given.
  if (product !== undefined && !compose(env).products.has(product)) return false;

  const line = Object.values(BUILTIN_MODULES).find(
    (entry) => entry.kind === 'adapter' && entry.line === 'module' && entry.manifest === manifest,
  );
  if (line === undefined || line.kind !== 'adapter' || line.line !== 'module') return true;

  const channel = line.package === undefined ? undefined : CHANNEL_OF_PACKAGE[line.package];
  if (channel !== undefined) return builtInChannelUsable(channel, env);

  // A sign in with no registered app cannot start; a pasted key form needs no app.
  if (line.hostApp === undefined || line.hostApp(env) !== undefined) return true;
  const type = credentialTypeOf(manifest.requiredCredentialType);
  return type !== null && isKeyEntryConnectable(type);
}

function webSearchConfigured(env: NodeJS.ProcessEnv): boolean {
  let provider;
  try {
    provider = resolveWebSearchProvider(env);
  } catch {
    return false;
  }
  switch (provider) {
    case 'google':
      return present(env, 'GOOGLE_CUSTOM_SEARCH_API_KEY') && present(env, 'GOOGLE_CX');
    case 'brightdata':
      return missingBrightDataSerpVars(env).length === 0;
    default:
      return provider satisfies never;
  }
}

// The @lf/web plugins that call the search tool (read at the pinned
// @listen-fire/web: linkedin_enrichment via findLinkedIn, the other two via
// search). Research is left out: its agentic engine searches through the model
// provider, and the web index only backs its profile read.
const PLUGINS_NEEDING_WEB_SEARCH: ReadonlySet<string> = new Set(
  [LINKEDIN_ENRICHMENT_PLUGIN, LINKEDIN_RESEARCH_PLUGIN, WEB_RESEARCH_PLUGIN].map((declaration) =>
    pluginKey(BUNDLED_PLUGINS_PACKAGE, pluginProgramName(declaration.signature.name)),
  ),
);

export function bundledPluginUsable(key: string, env: NodeJS.ProcessEnv = process.env): boolean {
  return !PLUGINS_NEEDING_WEB_SEARCH.has(key) || webSearchConfigured(env);
}
