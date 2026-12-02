import {
  ATTIO_APP_ID,
  GMAIL_APP_ID,
  SLACK_APP_ID,
  appIdForArrival,
  arrivedByRetiredWay,
  attioCredentialWay,
  isLegacyApp,
  defaultAppIdForType,
} from '../app_id';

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

  it('appIdForArrival: records an Attio sign-in or pasted token; types with one way in have nothing to record', () => {
    expect(appIdForArrival({ type: 'ATTIO', arrival: 'signed-in', credentials: {} })).toBe(ATTIO_APP_ID.signIn);
    expect(appIdForArrival({ type: 'ATTIO', arrival: 'entered', credentials: {} })).toBe(ATTIO_APP_ID.pastedToken);
    expect(appIdForArrival({ type: 'AFFINITY', arrival: 'entered', credentials: {} })).toBeUndefined();
  });

  it('appIdForArrival: a Gmail mailbox is recorded by what is stored, a Slack sign-in as the Listen-Fire app', () => {
    const signedIn = {
      mailbox: 'deals@example.com',
      accessToken: 'a',
      refreshToken: 'r',
      expiresAt: 1,
      grantedScopes: [],
    };
    expect(appIdForArrival({ type: 'GOOGLE_GMAIL', arrival: 'signed-in', credentials: signedIn })).toBe(GMAIL_APP_ID.oauthMailbox);
    // A pasted refresh token is stored as the sign-in it stands in for.
    expect(appIdForArrival({ type: 'GOOGLE_GMAIL', arrival: 'entered', credentials: signedIn })).toBe(GMAIL_APP_ID.oauthMailbox);
    expect(appIdForArrival({ type: 'GOOGLE_GMAIL', arrival: 'entered', credentials: { mailbox: 'deals@example.com' } })).toBe(
      GMAIL_APP_ID.delegatedMailbox,
    );
    expect(appIdForArrival({ type: 'SLACK', arrival: 'signed-in', credentials: {} })).toBe(SLACK_APP_ID.movements);
  });

  it('arrivedByRetiredWay: the retired Gmail sign-in and the legacy Slack app', () => {
    expect(arrivedByRetiredWay({ type: 'GOOGLE_GMAIL', appId: null })).toBe(true);
    expect(arrivedByRetiredWay({ type: 'GOOGLE_GMAIL', appId: GMAIL_APP_ID.legacySignIn })).toBe(true);
    expect(arrivedByRetiredWay({ type: 'GOOGLE_GMAIL', appId: GMAIL_APP_ID.oauthMailbox })).toBe(false);
    expect(arrivedByRetiredWay({ type: 'SLACK', appId: SLACK_APP_ID.legacy })).toBe(true);
    expect(arrivedByRetiredWay({ type: 'SLACK', appId: SLACK_APP_ID.movements })).toBe(false);
    expect(arrivedByRetiredWay({ type: 'AFFINITY', appId: null })).toBe(false);
  });

  it('attioCredentialWay: reads the record, and null for a row from before it', () => {
    expect(attioCredentialWay(ATTIO_APP_ID.signIn)).toBe('sign-in');
    expect(attioCredentialWay(ATTIO_APP_ID.pastedToken)).toBe('pasted-token');
    expect(attioCredentialWay(null)).toBeNull();
  });
});
