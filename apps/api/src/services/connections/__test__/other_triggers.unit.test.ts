import { isOtherTriggerKind } from '../other_triggers';

describe('isOtherTriggerKind', () => {
  it.each(['SLACK', 'slack', 'CUSTOM_EMAIL', 'INBOUND_WHATSAPP', 'WEB', 'AFFINITY'])('%s is covered', (kind) => {
    expect(isOtherTriggerKind(kind)).toBe(false);
  });

  it('a kind nothing covers is another trigger', () => {
    expect(isOtherTriggerKind('WEB_QUESTION')).toBe(true);
    expect(isOtherTriggerKind('SOMETHING_NEW')).toBe(true);
  });
});
