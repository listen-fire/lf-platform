import type { Chapter } from '../types';

export const serving: Chapter = {
  id: 'serving',
  title: 'Serving it publicly with module-kit',
  content: `## Serving it publicly with module-kit

Write the module with module-kit's \`defineModule\`: it declares the manifest
and routes \`invokePlugin\` to your functions. Then serve it:

\`\`\`
MODULE_TOKEN=<your secret> serve-module ./words.ts --host 0.0.0.0 --port 8080
\`\`\`

- \`serve-module\` requires \`Authorization: Bearer <MODULE_TOKEN>\`, so the
  server answers as **bearer**. Choose bearer when you install.
- It speaks plain HTTP. The platform reaches only \`https\`, so put TLS in front
  of it: a reverse proxy or your host's own HTTPS.
- The address must be public. Loopback works only in development. A redirect
  is refused, so give the final address.

### Any language

A server that is not built with module-kit only needs one POST endpoint that
checks the secret and answers \`manifest\` and \`invokePlugin\` as the earlier
chapters show.

### The secret

Pick a long random secret. Bearer is the default: your server checks
\`Authorization: Bearer <secret>\`. A server that wants another header can use a
shared secret instead, which sends \`x-listen-fire-adapter-secret\` unless the
installer names a different header.`,
};
