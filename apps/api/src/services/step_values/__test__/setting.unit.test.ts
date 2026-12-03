// The recording option a run is started with, and how long its values stay.

import { STEP_VALUE_BYTES, valueDaysOf } from 'platform-constants/step_values';

import { engineRecordingOf } from '../setting';

describe('the engine recording option', () => {
  it('gives a run that records values a 4 MB budget', () => {
    expect(STEP_VALUE_BYTES).toBe(4 * 1024 * 1024);
    expect(engineRecordingOf('values')).toEqual({ level: 'values', maxValueBytes: STEP_VALUE_BYTES });
  });

  it('gives a run that records no values no budget', () => {
    expect(engineRecordingOf('places')).toEqual({ level: 'places' });
    expect(engineRecordingOf('none')).toEqual({ level: 'none' });
  });
});

describe("a run's value days", () => {
  it('are 7 for a run that succeeded, and the team’s for one that did not', () => {
    expect(valueDaysOf({ succeeded: true, teamDays: 30 })).toBe(7);
    expect(valueDaysOf({ succeeded: true, teamDays: 90 })).toBe(7);
    expect(valueDaysOf({ succeeded: false, teamDays: 90 })).toBe(90);
  });

  it('are never longer than the team chose', () => {
    expect(valueDaysOf({ succeeded: true, teamDays: 7 })).toBe(7);
    expect(valueDaysOf({ succeeded: false, teamDays: 7 })).toBe(7);
  });
});
