import type { Chapter } from '../types';

export const declarations: Chapter = {
  id: 'declarations',
  title: 'Declarations: credentials, settings, limits, polling, plugins, kind',
  content: `## Declarations: credentials, settings, limits, polling, plugins, kind

Beyond its methods, your manifest may declare more. A declaration and its
method go together: \`poll\` needs the \`poll\` method, \`periodic\` needs
\`runPeriodic\`, \`plugins\` needs \`invokePlugin\`. A manifest with one but
not the other, or with a name declared twice, is refused.

### credentials

What a user must hold to reach the provider behind your system. Several
declarations are alternatives; a connection fills exactly one.

\`\`\`json
"credentials": [
  { "name": "acme", "kind": "static", "fields": [{ "name": "api_key", "label": "API key" }] }
]
\`\`\`
- \`name\` is ASCII lower case.
- \`kind\` is \`static\` (entered once, never refreshed) or \`oauth2\` (needs an
  \`oauth2\` block with \`authorizeUrl\` and \`tokenUrl\`, and optionally
  \`scopes\`, \`clientAuth\`, \`pkce\`).
- A field is secret unless it says \`"secret": false\`.
- Each request carries the one credential the connection uses, as
  \`credential\`. Never log it or echo it in an error.
- If a call changed the credential (a refreshed token), answer
  \`credentialUpdate\` beside the result. Answer \`credential_refused\` when the
  provider rejected it, and Listen-Fire refreshes and retries once.

### settings

Construction arguments the installer supplies, such as a base id.

\`\`\`json
"settings": [{ "name": "base", "label": "The base id" }]
\`\`\`
Each is \`{ name, label?, secret?, optional? }\`. They arrive on every request
as \`"settings": { "base": "app123" }\`.

### limits

The provider's call limits, so Listen-Fire never sends more.

\`\`\`json
"limits": [{ "scope": "credential", "calls": 100, "per": "10s" }, { "scope": "module", "concurrent": 4 }]
\`\`\`
- \`scope\` is \`credential\`, \`module\`, \`install\` or \`team\`.
- \`calls\` and \`per\` (\`500ms\`, \`10s\`, \`1m\`, \`1h\`, \`1d\`) go together;
  \`concurrent\` caps calls at once.
- A provider's "too many requests" is answered by adding \`retryAfter\`
  (seconds) beside the result or error.

### poll

A source with no webhooks is polled. Declare \`"poll": { "intervalSeconds": 300 }\`
and implement \`poll\`: \`{ edge, filter?, scope?, cursor? }\` →
\`{ arrivals, cursor?, pollAgainAt? }\`.
- The first poll only arms the cursor and fires nothing.
- Answer \`pollAgainAt\` (an ISO time) when you know the next thing is due.
- Set \`takenApplied: true\` on an arrival only when you applied \`filter\`.

### periodic

Housekeeping on a schedule, such as renewing a webhook the provider expires:
\`"periodic": [{ "name": "renew_webhook", "intervalSeconds": 86400 }]\`.
Listen-Fire calls \`runPeriodic({ name })\` and you answer \`null\`.

### plugins

A module may also serve plugins, functions an automation calls. See the
plugin authoring book for the manifest and \`invokePlugin\`.

### kind

\`"kind"\` says what the module is: \`"adapter"\` or \`"plugin"\`. Leave it out
and a module is an adapter, or a plugin package when it declares \`plugins\`.
The third kind, \`core\`, fills one of the host's own services and is not
installed from a team's pages.`,
};
