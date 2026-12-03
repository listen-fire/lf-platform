import { PROTOCOL_MINOR } from 'engine-contracts';

import type { Chapter } from '../types';

export const reference: Chapter = {
  id: 'reference',
  title: 'Reference: skeleton, manifest, install, and agent prompt',
  content: `## Reference: skeleton, manifest, install, and agent prompt

Everything you need to stand up a working adapter end to end: a runnable
server skeleton, the manifest that registers it, the install steps, and
a copy-paste prompt you can hand to a coding agent.

### Reference skeleton (Node/Express — translate to any stack)

\`\`\`js
import express from 'express';
const app = express();
app.use(express.json());

const SECRET = process.env.ADAPTER_SECRET;
const COMPANY = {
  typeId: 'Company', displayName: 'Company',
  fields: [
    { fieldId: 'Name', displayName: 'Name', kind: 'string', writable: true, required: true },
    { fieldId: 'Description', displayName: 'Description', kind: 'string', writable: true, required: false },
  ],
  references: [],
};

const handlers = {
  manifest: () => ({
    protocolVersion: 2, adapterType: 'acme_crm', supportedTriggers: [],
    runtimeCapabilities: { traversal: { incoming: false, edgeProperties: false }, resources: false },
    methods: ['listEntryPoints','describe','resolveEntity','getFieldValue','getRelated','createRecord','updateRecord','deleteRecord'],
  }),
  listEntryPoints: () => [{ typeId: 'Company', displayName: 'Company', writable: true, readable: true }],
  describe: ({ typeId }) => (typeId === 'Company' ? COMPANY : null),
  resolveEntity: () => ({ candidates: [] }),            // always-create; add real matching later
  getFieldValue: () => null,
  getRelated: () => [],
  createRecord: ({ recordType, fields }) => {
    const externalId = myCrm.create(recordType, fields);  // ← your system
    return { adapterType: 'acme_crm', externalId, recordType, data: {} };
  },
  updateRecord: ({ recordType, externalId, fields, parentLinks }) => {
    if (!myCrm.exists(externalId)) return { notFound: true };
    myCrm.update(externalId, fields);                     // ← your system
    // Say what became of the parent: Company has no parent edges here, so a
    // write that named one asked for something this connector cannot do.
    const association = (parentLinks ?? []).length === 0 ? 'none' : 'unsupported';
    return { adapterType: 'acme_crm', externalId, recordType, data: {}, association };
  },
  deleteRecord: ({ externalId }) => { myCrm.delete(externalId); return {}; },
};

app.post('/', async (req, res) => {
  if (req.headers.authorization !== \`Bearer \${SECRET}\`) {
    return res.status(401).json({ ok: false, error: { code: 'unauthorized', message: 'bad secret', retryable: false } });
  }
  const { protocolVersion, method, params } = req.body ?? {};
  if (protocolVersion !== '2') {
    return res.json({ ok: false, error: { code: 'protocol_version', message: 'expected protocol version 2', retryable: false } });
  }
  const fn = handlers[method];
  if (!fn) return res.json({ ok: false, error: { code: 'method_not_implemented', message: method, retryable: false } });
  try {
    res.json({ ok: true, result: (await fn(params)) ?? null });
  } catch (e) {
    res.json({ ok: false, error: { code: 'adapter_error', message: String(e), retryable: true } });
  }
});

app.listen(process.env.PORT ?? 8080);
\`\`\`

### The manifest

Your server's \`manifest\` answer is what Listen-Fire stores; there is no
separate file. See the protocol chapter for its shape. Points that matter
when you write it:

- \`adapterType\` is the slug an automation connects it by, after \`#\`
  (\`connect #acme_crm using acme\`). A slug a team already sees (built in,
  or installed) is refused.
- \`description\` (optional) is shown when installing.
- \`methods\` must equal what your server implements.
- \`protocolVersion\` is \`2\`. \`protocolMinor\` is optional: the minor of
  version 2 your server needs its host to speak, up to \`2.${PROTOCOL_MINOR}\`
  (the current one); a higher minor is refused by name.
- The address and the secret are not in the manifest. The installer gives
  them.

### Installing it in Listen-Fire

1. Host your server at a stable public HTTPS address.
2. A team admin opens the **Adapters** page and chooses **Add your own**.
   They paste the address and secret, and say how your server checks the
   secret: bearer (the default), or a shared secret header.
3. Listen-Fire reads your manifest and shows what the server offers. Install
   it. The adapter now appears in your automations.
4. When your server changes, choose **Refresh** to read the manifest again.
   **Remove** takes the adapter away. Both first list the saved automations
   that would break, or that could not be checked.
5. Use it in an automation:
   \`\`\`
   crm = connect #acme_crm using acme
   function push(e: <inbox-[:\`Email Received\`]->>) {
     e-[m:record]-> {
       write crm-[:Company]-> { Name: m.\`Subject\` }
     }
   }
   \`\`\`
   \`connect #acme_crm\` is the plain form; \`using acme\` names the
   connection that holds the secret.

### Prompt to hand your coding agent

Give your agent this whole handbook plus the brief below (fill in the
bracketed parts for your deployment):

> You are building a "remote adapter" — an HTTP server that lets the
> Listen-Fire automation platform read from and write to our CRM. Follow the
> adapter handbook exactly. Deliverables:
> 1. An HTTP server (in <our stack>) implementing the protocol against
>    our CRM's API: \`manifest\`, \`listEntryPoints\`, \`describe\`,
>    \`resolveEntity\`, \`getFieldValue\`, \`getRelated\`,
>    \`createRecord\`, \`updateRecord\`, \`deleteRecord\`. Map our CRM's
>    objects to Listen-Fire types (start with <Company/Deal/…>) and our fields
>    to their \`displayName\`s. Authenticate every request. Implement
>    real \`resolveEntity\` matching on <our unique fields> so records
>    dedupe instead of duplicating. Return \`{ notFound: true }\` from
>    \`updateRecord\` for a missing id.
> 2. The \`manifest\` answer, with the exact \`methods\` you implemented, and
>    how to run the server at a public HTTPS address.
> If our CRM can tell us when records are created or change, also follow
> the events chapter.
> Confirm both \`ok:true\` and \`ok:false\` responses use HTTP 200, and
> that the manifest's \`methods\` array matches the implemented handlers.
> Do not put the secret in the manifest.`,
};
