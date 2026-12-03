import type { Chapter } from '../types';

export const overview: Chapter = {
  id: 'overview',
  title: 'What a plugin module is',
  content: `## What a plugin module is

A plugin module is an HTTPS server that offers functions to automations. An
automation calls one like any other step: it passes arguments and gets a
value, a record, a list of records, or a file back.

Write one when an automation needs logic Listen-Fire does not have: your own
formatting, a lookup against a private service, a document you generate.
To read or write a system's records, build an adapter instead (see the
adapter authoring book). One server may serve both.

### The three pieces

1. **Declare** the package and each plugin's signature in the manifest.
   The checker reads the signature, so a wrong call is caught when the
   automation is checked, not when it runs.
2. **Answer calls.** For each call, Listen-Fire sends \`invokePlugin\` with the
   plugin's name and arguments, and you answer.
3. **Install it.** A team admin pastes the server's address and secret on the
   **Plugins** page.

### What an automation writes

\`\`\`
import { \`@acme/words\` as words } from plugins
initials = words.initials(name)
\`\`\`

The package name (\`@acme/words\`) is matched exactly. A plugin named
\`fetch-url\` is called \`fetchUrl\`.

### Who can call it

Anyone on the team that installed it, from automations on the current
language release. Another team never sees it.`,
};
