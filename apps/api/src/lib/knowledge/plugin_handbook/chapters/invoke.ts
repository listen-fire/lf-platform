import type { Chapter } from '../types';

export const invoke: Chapter = {
  id: 'invoke',
  title: 'invokePlugin: the call and its answer',
  content: `## invokePlugin: the call and its answer

Every call is a POST of one JSON envelope to your address.

\`\`\`json
{
  "protocolVersion": "2",
  "method": "invokePlugin",
  "cacheScopeId": "c0ffee",
  "params": { "name": "initials", "config": { "name": "Ada Lovelace" }, "extractedContext": {} }
}
\`\`\`

- \`name\` is the plugin's name as you declared it.
- \`config\` holds the author's arguments, by argument name.
- \`extractedContext\` holds fields already extracted when the plugin runs
  inside a \`through [ … ]\` stage; it is empty otherwise.

### The answer

Answer inside the envelope, with HTTP 200:

\`\`\`json
{ "ok": true, "result": { "data": { "value": "AL" } } }
\`\`\`

\`result\` may carry:

- \`data\`: the value. For a \`value\` output, \`data.value\`. For a \`record\`
  output, the record's fields. Answer none with no \`data\` (or \`data: null\`)
  and no \`text\`.
- \`text\`: text. A \`value\` output of type \`text\` may answer it here.
- \`records\`: one per item, for a \`records\` output.
- \`files\`: \`{ "<field>": { "name", "contentType", "base64" } }\`. Bytes go
  inline. The platform stores each file and puts it at \`data.<field>\`. A
  \`value\` output of type \`file\` answers it as \`files.value\`.
- \`outcome\`: a short note for the run's trace.
- \`costMicrodollars\`: what the call cost that nothing else priced.
- \`warnings\`: text the author should see; each shows as a warning on the run.

A shape the manifest did not promise is refused as malformed.

### Errors

Answer \`{ "ok": false, "error": { "code", "message", "retryable" } }\` with
HTTP 200. The call fails the run that made it, with your message. Use 401
only when the secret is wrong.

### Pure plugins

A pure plugin may be asked many times in a row for the same arguments, so keep
it quick and free of side effects. If an answer changes without the arguments
changing, set \`maxAgeSeconds\`; the platform keeps it no longer than that.`,
};
