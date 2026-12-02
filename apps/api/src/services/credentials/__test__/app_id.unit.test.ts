import { ATTIO_APP_ID, SLACK_APP_ID, appIdForArrival, attioCredentialWay, isLegacyApp, defaultAppIdForType } from '../app_id';

describe('credential app_id', () => {
  it('isLegacyApp: null / the legacy value are legacy, the modern one is not', () => {
    expect(isLegacyApp(null)).toBe(true);
    expect(isLegacyApp(undefined)).toBe(true);
    expect(isLegacyApp(SLACK_APP_ID.legacy)).toBe(true);
    expect(isLegacyApp(SLACK_APP_ID.movements)).toBe(false);
    expect(isLegacyApp('listen-fire')).toBe(false);
  });

  it('defaultAppIdForType: Slack defaults to the modern app; others undefined', () => {
    expect(defaultAppIdForType('SLACK')).toBe('listen-fire');
    expect(defaultAppIdForType('ATTIO')).toBeUndefined();
    expect(defaultAppIdForType('GOOGLE')).toBeUndefined();
  });

  it('appIdForArrival: records an Attio sign-in or pasted token; every other type has nothing to record', () => {
    expect(appIdForArrival('ATTIO', 'signed-in')).toBe(ATTIO_APP_ID.signIn);
    expect(appIdForArrival('ATTIO', 'entered')).toBe(ATTIO_APP_ID.pastedToken);
    expect(appIdForArrival('AFFINITY', 'entered')).toBeUndefined();
    expect(appIdForArrival('SLACK', 'signed-in')).toBeUndefined();
  });

  it('attioCredentialWay: reads the record, and null for a row from before it', () => {
    expect(attioCredentialWay(ATTIO_APP_ID.signIn)).toBe('sign-in');
    expect(attioCredentialWay(ATTIO_APP_ID.pastedToken)).toBe('pasted-token');
    expect(attioCredentialWay(null)).toBeNull();
  });
});
