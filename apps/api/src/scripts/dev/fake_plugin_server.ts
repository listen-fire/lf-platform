/**
 * A plugin module served over the wire, for tests and the dev loop to install
 * "by address": `@acme/words`, the example plugin module of the language's
 * `lf-custom-plugin` project (`initials`), and `is-short`, a pure one the
 * platform may ask from a listen's filter. It listens on 127.0.0.1, a host the
 * public address fetch reaches in development and test only.
 *
 * `calls` names each plugin the server was asked to run, in order.
 */
import { serveModule, type PluginModuleDefinition } from 'module-kit';

export const FAKE_WORDS_PACKAGE = '@acme/words';
export const FAKE_PLUGIN_TOKEN = 'fake-plugin-token';

export const WORDS_MODULE: PluginModuleDefinition = {
  kind: 'plugin',
  name: FAKE_WORDS_PACKAGE,
  credentials: [],
  plugins: [
    {
      priced: false,
      signature: {
        name: 'initials',
        description: 'The initials of a name: "Vireo Robotics" is "VR".',
        params: [{ name: 'name', type: { kind: 'string' }, required: true }],
        dataDependency: 'none',
        additions: {},
        effects: {},
        output: { kind: 'value', type: { kind: 'string' } },
      },
    },
    {
      priced: false,
      pure: true,
      maxAgeSeconds: 60,
      signature: {
        name: 'is-short',
        description: 'Whether a text is at most ten characters.',
        params: [{ name: 'text', type: { kind: 'string' }, required: true }],
        dataDependency: 'none',
        additions: {},
        effects: {},
        output: { kind: 'value', type: { kind: 'boolean' } },
      },
    },
  ],
  create: () => ({
    invokePlugin: async ({ name, config }) => {
      if (name === 'is-short' || name === 'is_short') {
        const text = typeof config.text === 'string' ? config.text : '';
        return { data: { value: text.length <= 10 } };
      }
      const given = typeof config.name === 'string' ? config.name : '';
      const initials = given
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => (word[0] ?? '').toUpperCase())
        .join('');
      return { text: initials };
    },
  }),
};

export interface FakePluginServer {
  baseUrl: string;
  calls: string[];
  close(): Promise<void>;
}

export async function startFakePluginServer(
  options: { token?: string; definition?: PluginModuleDefinition; port?: number } = {},
): Promise<FakePluginServer> {
  const definition = options.definition ?? WORDS_MODULE;
  const calls: string[] = [];
  const served = await serveModule({
    token: options.token ?? FAKE_PLUGIN_TOKEN,
    port: options.port ?? 0,
    definition: {
      ...definition,
      create: (ctx) => {
        const methods = definition.create(ctx);
        return {
          ...methods,
          invokePlugin: async (input) => {
            calls.push(input.name);
            return methods.invokePlugin(input);
          },
        };
      },
    },
  });
  return {
    baseUrl: `http://127.0.0.1:${served.port}/`,
    calls,
    close: () =>
      new Promise((resolve, reject) => {
        served.server.close((error) => (error === undefined ? resolve() : reject(error)));
        served.server.closeAllConnections();
      }),
  };
}
