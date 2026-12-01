import { gestureStep } from 'diagram-view/gestures';

describe('gestureStep', () => {
  it('pans with one finger', () => {
    expect(gestureStep([{ id: 1, x: 10, y: 10 }], [{ id: 1, x: 25, y: 5 }])).toMatchObject({ dx: 15, dy: -5, scale: 1 });
  });

  it('zooms with two fingers about their midpoint', () => {
    const step = gestureStep(
      [{ id: 1, x: 0, y: 0 }, { id: 2, x: 100, y: 0 }],
      [{ id: 1, x: 0, y: 0 }, { id: 2, x: 150, y: 0 }],
    );
    expect(step.scale).toBeCloseTo(1.5);
    expect(step).toMatchObject({ cx: 75, cy: 0 });
  });

  it('does nothing when a finger lands or lifts', () => {
    expect(gestureStep([{ id: 1, x: 0, y: 0 }], [{ id: 1, x: 40, y: 0 }, { id: 2, x: 90, y: 0 }])).toMatchObject({ dx: 0, dy: 0, scale: 1 });
  });
});
