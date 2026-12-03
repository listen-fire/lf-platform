import type { Chapter } from '../types';

export const manifest: Chapter = {
  id: 'manifest',
  title: 'The manifest a plugin server answers',
  content: `## The manifest a plugin server answers

Listen-Fire asks \`manifest\` with the secret when a team installs the server
and each time it refreshes. The answer is what is stored.

\`\`\`json
{
  "protocolVersion": 2,
  "adapterType": "acme_words",
  "description": "Small text helpers.",
  "supportedTriggers": [],
  "methods": ["manifest", "invokePlugin"],
  "plugins": {
    "package": "@acme/words",
    "plugins": [
      {
        "name": "initials",
        "spec": {
          "args": ["name"],
          "priced": false,
          "pure": true,
          "maxAgeSeconds": 60,
          "argTypes": { "name": "text" },
          "requiredArgs": ["name"],
          "effects": {},
          "output": { "kind": "value", "type": "text" },
          "description": "The initials of a name."
        }
      }
    ]
  }
}
\`\`\`

### The top level

- \`adapterType\` is the module's slug, a short name of your own. One that a
  team already sees (a built in, or another install) is refused.
- \`supportedTriggers\` is \`[]\`, and \`methods\` is \`["manifest", "invokePlugin"]\`.
- \`description\` is optional and shown when installing.

### The package

- \`package\` is the tag a program imports, such as \`@acme/words\`. Packages
  starting \`@lf/\` or \`@lf-platform/\` are reserved for Listen-Fire and refused.
- Each plugin's \`name\` is how your server knows it. A program calls the camel
  case of it: \`fetch-url\` becomes \`fetchUrl\`. Two names that camel-case the
  same are one plugin declared twice, and refused.

### The spec

The spec is what the checker reads. If the checker cannot read it, installing
refuses the server.

- \`args\` lists the argument names in call order.
- \`argTypes\` gives each argument a type. \`requiredArgs\` lists those a call
  must give.
- \`output\` is one of:
  - \`{ "kind": "value", "type": T }\`
  - \`{ "kind": "record", "fields": { "name": T } }\`, adding
    \`"maybeAbsent": true\` when it may answer no record
  - \`{ "kind": "records", "fields": { "name": T } }\`
- \`effects\` says what it touches, such as \`{ "reads": ["the web"] }\`;
  \`{}\` when nothing.
- \`priced\` is \`true\` if a call may cost money (see the installing chapter).
- \`description\` is shown to authors when they hover a call.
- \`pure: true\` promises the same arguments give the same answer. Only a pure
  plugin may be used in a listen's filter or a wait's \`WHERE\`.
  \`maxAgeSeconds\` (a whole number above zero) says how long an answer may be
  kept, and is allowed only with \`pure\`.
- \`fedArgs\` and \`fedByExtraction\` serve plugins fed by a \`through [ … ]\`
  stage; leave them out otherwise.

### Types

A type \`T\` is one of:

- \`"text"\`, \`"number"\`, \`"boolean"\`, \`"date"\`, \`"datetime"\`, \`"file"\`,
  \`"json"\`
- \`{ "kind": "list", "of": T }\`, \`{ "kind": "dict", "of": T }\`,
  \`{ "kind": "tuple", "of": [T, …] }\`
- \`{ "kind": "enum", "options": ["a", "b"] }\`
- \`{ "kind": "maybeAbsent", "of": T }\`
- \`{ "kind": "branded", "of": T, "brands": ["claim:email/address"] }\`: a
  value that must carry the brand. A call with plain text is refused.

An argument may also be \`{ "kind": "union", "of": [T, …] }\`, one of several
branded types.`,
};
