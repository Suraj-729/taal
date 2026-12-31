import {
  calculateBmr,
  dailyBurn,
  recordedKcal,
  runKcal,
  stepsDuringRun,
  stepsToKm,
  walkingKcal,
  walkKcal,
} from '../energy';

describe('calculateBmr', () => {
  it('follows Mifflin-St Jeor', () => {
    expect(calculateBmr({ kg: 70, heightCm: 175, age: 30, sex: 'male' })).toBe(1648.75);
    expect(calculateBmr({ kg: 60, heightCm: 160, age: 25, sex: 'female' })).toBe(1314);
  });

  it('differs by exactly 166 between the two constants', () => {
    const body = { kg: 80, heightCm: 180, age: 40 };
    expect(
      calculateBmr({ ...body, sex: 'male' }) - calculateBmr({ ...body, sex: 'female' }),
    ).toBe(166);
  });
});

describe('dailyBurn', () => {
  it('is BMR x 1.2 plus tracked activity', () => {
    expect(dailyBurn(1500, 0)).toBe(1800);
    expect(dailyBurn(1500, 250)).toBe(2050);
  });

  it('ignores negative activity', () => {
    expect(dailyBurn(1500, -100)).toBe(1800);
  });
});

describe('activity calories', () => {
  it('uses 1.0 for running and 0.5 for walking', () => {
    expect(runKcal(70, 5)).toBe(350);
    expect(walkKcal(70, 5)).toBe(175);
  });

  it('turns steps into distance from height', () => {
    expect(stepsToKm(10_000, 170, 'male')).toBeCloseTo(7.055, 3);
    expect(stepsToKm(-5, 170, 'male')).toBe(0);
  });

  it('gives the walked part of a recorded run the walking rule', () => {
    expect(recordedKcal(70, 5000, 0)).toBe(350);
    expect(recordedKcal(70, 3000, 2000)).toBe(210 + 70);
  });

  const body = { kg: 70, heightCm: 170, sex: 'male' as const };

  it('does not count steps taken during a run as walking', () => {
    const walkOnly = walkingKcal({ ...body, totalSteps: 4000, runs: [] });
    const withRuns = walkingKcal({
      ...body,
      totalSteps: 10_000,
      runs: [{ steps: 5000 }, { steps: 1000 }],
    });
    expect(withRuns).toBeCloseTo(walkOnly, 6);
  });

  it('never goes negative when a run has more steps than the day total', () => {
    expect(walkingKcal({ ...body, totalSteps: 100, runs: [{ steps: 1300 }] })).toBe(0);
  });

  it('uses distance when the step count is late or missing', () => {
    const run = { runM: 6000, walkM: 0, heightCm: 170, sex: 'male' as const };
    expect(stepsDuringRun({ ...run, measured: null })).toBe(5000);
    expect(stepsDuringRun({ ...run, measured: 40 })).toBe(5000);
    expect(stepsDuringRun({ ...run, measured: 5800 })).toBe(5800);
  });

  it('counts a recorded walk once, at the same rate as its steps', () => {
    const walkM = 1000 * stepsToKm(2000, 170, 'male');
    const steps = stepsDuringRun({ runM: 0, walkM, heightCm: 170, sex: 'male', measured: null });
    expect(steps).toBe(2000);
    expect(walkingKcal({ ...body, totalSteps: 2000, runs: [{ steps }] })).toBe(0);
  });
});
