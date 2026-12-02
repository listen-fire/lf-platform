// The diagram's fixture program and its two systems.

import { mockCatalogSnapshot, type InstanceSchema } from 'movement-lang';

/** The trigger side, plus the pause: a desk whose notes a listen hears, and
 *  whose Query root awaits a Reply. */
const deskSchema: InstanceSchema = {
  positions: {
    note: { properties: { text: 'text', box: 'text' }, edges: {} },
    reply: { properties: { answer: 'boolean' }, edges: {} },
  },
  collections: { Query: { target: 'Query' }, note: { target: 'note', readable: false, listenable: true } },
  supportsInPlaceUpdate: true,
  writableRoots: {
    Query: {
      fields: { prompt: 'text' },
      resultShape: { externalId: 'text' },
      edges: { Reply: { target: 'reply', listenable: true } },
    },
  },
};

/** The write side: a two-record graph with a parent edge. */
const ledgerSchema: InstanceSchema = {
  positions: {
    Orgs: { properties: { Title: 'text' }, edges: { Entries: { target: 'Entries', writable: true } } },
    Entries: { properties: { Amount: 'number' }, edges: {} },
  },
  collections: { Orgs: { target: 'Orgs' } },
  supportsInPlaceUpdate: true,
  writableRoots: {
    Orgs: {
      fields: { Title: 'text' },
      resultShape: { externalId: 'text' },
      edges: { Entries: { target: 'Entries', writable: true } },
    },
    Entries: { fields: { Amount: 'number', Stage: 'text' }, resultShape: {} },
  },
};

const catalogSpec: Parameters<typeof mockCatalogSnapshot>[0] = {
  adapters: {
    desk_sys: {
      constructionArgs: [{ name: 'credentials', kind: 'credential', required: true }],
      schema: deskSchema,
    },
    ledger_sys: {
      constructionArgs: [{ name: 'credentials', kind: 'credential', required: true }],
      schema: ledgerSchema,
    },
  },
  credentials: { desk_creds: { adapter: 'desk_sys' }, ledger_creds: { adapter: 'ledger_sys' } },
};

export const DIAGRAM_SNAPSHOT = mockCatalogSnapshot(catalogSpec);

export const DIAGRAM_SOURCE = `import { desk_sys, ledger_sys } from adapters
import { desk_creds, ledger_creds } from credentials

desk = connect desk_sys using desk_creds
books = connect ledger_sys using ledger_creds

function intake(n: <desk-[:note]->>) {
  facts = extractOne([n.\`text\`], node Facts: "what the note says" {
    who: <text> "who filed it"
    node vendor: "the supplier it mentions" {
      title: <text> "the supplier's name"
      node contact: "anyone named at the supplier" {
        email: <text> "their email address"
      }
    }
  })
  org = write books-[:Orgs]-> { unique by (\`Title\`) Title: n.\`text\` }
  entry = write org-[:Entries]-> { Amount: 12 }
  books-[shop:Orgs WHERE shop.\`Title\` == "acme"]-> {
    seen = shop.\`Title\`
  }
  org-[line:Entries]-> {
    seen_line = line.\`Amount\`
  }
  q = write desk-[:Query]-> { prompt: "approve this?" }
  ok = await new q-[:Reply]->
  if (ok) {
    write entry { Stage: "settled" }
  }
  await sleep(2d)
}

listen to desk-[n:note WHERE n.box == "inbound"]-> fire intake
`;

/** A saved library whose movement files an org, and a saved movement that
 *  imports it: the run snapshot carries the library among its files. */
export const DIAGRAM_LIBRARY_SOURCE = `import { ledger_sys } from adapters
import { ledger_creds } from credentials

books = connect ledger_sys using ledger_creds

export function \`File Org\`(title: <text>) {
  write books-[:Orgs]-> { unique by (\`Title\`) Title: title }
}
`;

export const DIAGRAM_IMPORTING_SOURCE = `import { \`File Org\` } from "lib/books"
import { desk_sys } from adapters
import { desk_creds } from credentials

desk = connect desk_sys using desk_creds

function intake(n: <desk-[:note]->>) {
  \`File Org\`(n.\`text\`)
}

listen to desk-[n:note WHERE n.box == "inbound"]-> fire intake
`;

export const DIAGRAM_SNAPSHOT_WITH_LIBRARY = { ...DIAGRAM_SNAPSHOT, files: { 'lib/books': { source: DIAGRAM_LIBRARY_SOURCE } } };

/** A library only its own readers may see the text of: it files a ledger
 *  entry under an org nobody else should read the name of. */
export const DIAGRAM_ENTRIES_LIBRARY_SOURCE = `import { ledger_sys } from adapters
import { ledger_creds } from credentials

books = connect ledger_sys using ledger_creds

export function \`Note Entry\`(amount: <number>) {
  org = write books-[:Orgs]-> { unique by (\`Title\`) Title: "held for the partners" }
  write org-[:Entries]-> { Amount: amount }
}
`;

/** The same "lib/books" library, now calling a movement it imports itself. */
export const DIAGRAM_NESTING_LIBRARY_SOURCE = `import { \`Note Entry\` } from "lib/entries"
import { ledger_sys } from adapters
import { ledger_creds } from credentials

books = connect ledger_sys using ledger_creds

export function \`File Org\`(title: <text>) {
  write books-[:Orgs]-> { unique by (\`Title\`) Title: title }
  \`Note Entry\`(12)
}
`;

export const DIAGRAM_SNAPSHOT_WITH_NESTED_LIBRARIES = {
  ...DIAGRAM_SNAPSHOT,
  files: { 'lib/books': { source: DIAGRAM_NESTING_LIBRARY_SOURCE }, 'lib/entries': { source: DIAGRAM_ENTRIES_LIBRARY_SOURCE } },
};
