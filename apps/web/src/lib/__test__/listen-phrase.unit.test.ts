import { describeListen } from 'platform-constants/listen_phrase';

const cond = 'Query == "-from:project-a.vc" and (Labels contains "INBOX" or Labels contains "SPAM")';
it('a gmail listen: system, phrase, and the condition as written', () =>
  expect(describeListen({ kind: 'gmail', address: `gmail-[:Messages where ${cond}]->`, configKey: null }))
    .toEqual({ system: 'gmail', phrase: 'New Gmail messages', condition: cond }));
it('no where, no condition', () =>
  expect(describeListen({ kind: 'slack', address: 'slack-[:Messages]->', configKey: null }))
    .toEqual({ system: 'slack', phrase: 'New Slack messages', condition: null }));
it('uppercase WHERE, an alias, and brackets inside quotes', () =>
  expect(describeListen({ kind: 'gmail', address: 'gmail-[m:Messages WHERE m.Subject == "a ] b"]->', configKey: null }).condition)
    .toBe('m.Subject == "a ] b"'));
it('manual is called directly', () =>
  expect(describeListen({ kind: 'manual', address: null, configKey: null })).toEqual({ system: 'manual', phrase: 'Called directly', condition: null }));
it('another automation failing', () =>
  expect(describeListen({ kind: 'system', address: 'sys-[e:Events WHERE e.Kind == "Run Failed"]->', configKey: null }))
    .toEqual({ system: 'system', phrase: 'Another automation fails', condition: null }));
it('schedules in words, else as written', () => {
  const at = (s: string, z = '') => describeListen({ kind: 'cron', address: `cron-[t:Ticks WHERE t.Schedule == "${s}"${z}]->`, configKey: s });
  expect(at('0 8 * * 1-5', ' AND t.Zone == "Europe/London"')).toEqual({ system: 'cron', phrase: 'Every weekday at 08:00', condition: 'Europe/London' });
  expect(at('*/15 * * * *').phrase).toBe('Every 15 minutes');
  expect(at('0 * * * *').phrase).toBe('Every hour');
  expect(at('30 9 * * *')).toMatchObject({ phrase: 'Every day at 09:30', condition: 'UTC' });
  expect(at('0 9 * * 1').phrase).toBe('Every Monday at 09:00');
  expect(at('0 9 1 * *').phrase).toBe('On schedule 0 9 1 * *');
});
it('several hops show the whole address as the condition', () =>
  expect(describeListen({ kind: 'crm', address: 'crm-[:Deals]->-[c:Changes where c.Stage == "Won"]->', configKey: null }).condition)
    .toBe('crm-[:Deals]->-[c:Changes where c.Stage == "Won"]->'));
it('a 1,500 character condition comes back whole', () => {
  const long = `Query == "${'x'.repeat(1480)}"`;
  expect(describeListen({ kind: 'gmail', address: `gmail-[:Messages where ${long}]->`, configKey: null }).condition).toBe(long);
});
it('text it cannot read is shown, not dropped', () =>
  expect(describeListen({ kind: 'gmail', address: 'gmail-[:Messages where', configKey: null }).condition).toBe('gmail-[:Messages where'));
it('a system named in its own edge is not said twice', () =>
  expect(describeListen({ kind: 'email', address: 'inbox-[e:Emails WHERE e.Key == "x"]->', configKey: null }).phrase).toBe('New emails'));
