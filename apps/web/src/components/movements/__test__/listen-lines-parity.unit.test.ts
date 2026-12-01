// Home reads a movement's listeners on the server (listen_lines.ts in the api);
// this panel reads them in the browser. The same text must give the same system
// and address on both, or Home and the automation page would say different things.

import { activeListensOf } from "../listeners-panel";

// Also the fixture of apps/api's listen_lines.unit.test.ts: change both together.
const source =
  'mail = connect gmail using Gmail\ngo = connect manual\nfunction triage(m: <mail-[:Messages]->>) {}\nlisten to mail-[m:Messages WHERE m.Query == "x"]-> fire triage\nlisten to go-[:Invocations]-> fire triage';

it("reads the same system and address as the server's listener lines", () => {
  expect(activeListensOf(source)?.map((l) => ({ kind: l.adapter, address: l.address, configKey: l.configKey }))).toEqual([
    { kind: "gmail", address: 'mail-[m:Messages WHERE m.Query == "x"]->', configKey: null },
    { kind: "manual", address: "go-[:Invocations]->", configKey: null },
  ]);
});
