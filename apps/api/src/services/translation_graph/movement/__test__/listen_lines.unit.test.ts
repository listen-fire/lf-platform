import { listenLinesOf } from '../listen_lines';

// The same text and answer pin the web listeners panel (listen-lines-parity.unit.test.ts there).
const source = 'mail = connect gmail using Gmail\ngo = connect manual\nfunction triage(m: <mail-[:Messages]->>) {}\nlisten to mail-[m:Messages WHERE m.Query == "x"]-> fire triage\nlisten to go-[:Invocations]-> fire triage';

it('pairs each listen with its construction', () =>
  expect(listenLinesOf(source, [])).toEqual([
    { kind: 'gmail', address: 'mail-[m:Messages WHERE m.Query == "x"]->', configKey: null },
    { kind: 'manual', address: 'go-[:Invocations]->', configKey: null },
  ]));
it('source that does not parse falls back to the trigger rows', () =>
  expect(listenLinesOf('listen to (', [{ kind: 'gmail', configKey: null }])).toEqual([{ kind: 'gmail', address: null, configKey: null }]));
