import type { Chapter } from '../types';

export const overview: Chapter = {
  id: 'overview',
  title: 'What a remote adapter is',
  content: `## What a remote adapter is

**Start with MCP.** If the system already has an MCP server, connect that
from the **Adapters** page: no server to write. Write a module server only
for what MCP cannot do: listening for events, triggers, and a typed schema
of your records.

A module server lets Listen-Fire read from and write to a system you
host — a homespun CRM, an internal tool, any HTTP-reachable data store — as
if it were a built-in integration. You need nothing from Listen-Fire's
codebase to build one. It is an HTTP server that speaks a small JSON
protocol; any language works.

### The two halves

1. **Build a protocol server.** One HTTPS endpoint that answers
   JSON-RPC-style calls — describing your data model, matching records,
   and reading and writing them. This is the bulk of the work, and it lives
   entirely in your stack.
2. **Install it by address.** A team admin opens **Adapters**, chooses
   **Add your own**, and pastes the server's address and secret. Listen-Fire
   asks the server for its manifest, shows what it offers, and installs it
   on a second click. There is no file to write. **Refresh** reads the
   manifest again when the server changes; **Remove** takes it away. Both
   first list the saved automations that would break, or that could not be
   checked.

### What Listen-Fire calls it for

Listen-Fire calls your single endpoint to introspect your data model
(\`describe\`, \`listEntryPoints\`), to match existing records against
incoming ones so it updates rather than duplicates (\`resolveEntity\`),
and to read and write records (\`getFieldValue\`, \`getRelated\`,
\`createRecord\`, \`updateRecord\`, \`deleteRecord\`). In the other
direction, your system tells Listen-Fire when something happens — a new
record, or the thing an automation is waiting on — through two push doors
or through webhooks Listen-Fire subscribes to.

### Speaking your natural names

You describe your data in Listen-Fire's neutral shape: **types** (e.g.
\`Company\`, \`Deal\`), each with **fields** (e.g. \`Name\`, \`Stage\`)
and optional **references** (edges to other types). Listen-Fire speaks your
*natural* names on the wire — the human-readable display names you
choose — and your server maps them to whatever your system uses
internally. Keeping the wire names equal to your system's field names,
where you can, makes that mapping the identity function.

### Read, write, or both

An adapter can be a write target (Listen-Fire pushes records into it), a read
source (Listen-Fire reads and traverses from it), or both. You implement only
the methods that make sense for your system and declare exactly that set
in your manifest; Listen-Fire never calls a method you did not declare. The
next chapters cover the protocol, the schema shapes, and a runnable
reference server you can start from.`,
};
