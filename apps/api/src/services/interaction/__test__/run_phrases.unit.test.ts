import { firedByPhrase, isRerunnable, summariseWrites } from '../run_phrases';

const landed = (a: string, t: string) => ({ a, t, k: 'create', c: true });
it('counts landed records', () =>
  expect(summariseWrites({ outcome: 'succeeded', dryRun: false, writes: Array.from({ length: 10 }, () => landed('affinity', 'Organization')) })).toBe('10 records written'));
it('says what a sent record was', () =>
  expect(summariseWrites({ outcome: 'succeeded', dryRun: false, writes: [landed('slack', 'Message')] })).toBe('1 Slack message sent'));
it('a failed run says how far it got', () =>
  expect(summariseWrites({ outcome: 'failed', dryRun: false, writes: Array.from({ length: 3 }, () => landed('affinity', 'Person')) })).toBe('stopped after 3 records written'));
it('nothing written', () =>
  expect(summariseWrites({ outcome: 'succeeded', dryRun: false, writes: [] })).toBe('no records written'));
it('a rehearsal landed nothing', () =>
  expect(summariseWrites({ outcome: 'succeeded', dryRun: true, writes: [{ ...landed('affinity', 'Person'), c: false }] })).toBe('1 write rehearsed, none landed'));
it('matches never count', () =>
  expect(summariseWrites({ outcome: 'succeeded', dryRun: false, writes: [{ a: 'affinity', t: 'Person', k: 'match', c: true }] })).toBe('no records written'));
it('firedBy: gmail with a sender', () =>
  expect(firedByPhrase({ adapterType: 'gmail', edge: 'Messages', who: 'sam@x.com', kind: null })).toBe('from a Gmail message from sam@x.com'));
it('firedBy: another automation failing', () =>
  expect(firedByPhrase({ adapterType: 'system', edge: 'Events', who: 'Cold Inbound Triage', kind: 'Run Failed' })).toBe('from Cold Inbound Triage failing'));
it('firedBy: schedule, hand, unknown', () => {
  expect(firedByPhrase({ adapterType: 'cron', edge: 'Ticks', who: null, kind: null })).toBe('from the schedule');
  expect(firedByPhrase({ adapterType: 'manual', edge: null, who: null, kind: null })).toBe('started by hand');
  expect(firedByPhrase({ adapterType: 'foo', edge: 'Things', who: null, kind: null })).toBe('from a Foo thing');
});
it('rerunnable: finished, has a delivery, not by hand', () => {
  expect(isRerunnable({ outcome: 'failed', deliveryId: 'd1', adapterType: 'gmail' })).toBe(true);
  expect(isRerunnable({ outcome: 'failed', deliveryId: null, adapterType: 'gmail' })).toBe(false);
  expect(isRerunnable({ outcome: 'failed', deliveryId: 'd1', adapterType: 'manual' })).toBe(false);
  expect(isRerunnable({ outcome: 'running', deliveryId: 'd1', adapterType: 'gmail' })).toBe(false);
});
