import {
  calculateBmr,
  dailyBurn,
  runKcal,
  stepsToKm,
  trackedActivityKcal,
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

  it('does not count steps taken during a run twice', () => {
    const body = { kg: 70, heightCm: 170, sex: 'male' as const };
    const walkOnly = trackedActivityKcal({ ...body, totalSteps: 4000, runs: [] });
    const withRun = trackedActivityKcal({
      ...body,
      totalSteps: 10_000,
      runs: [{ km: 5, steps: 6000 }],
    });
    expect(withRun).toBeCloseTo(walkOnly + 350, 6);
  });

  it('never goes negative when a run has more steps than the day total', () => {
    expect(
      trackedActivityKcal({
        kg: 70,
        heightCm: 170,
        sex: 'female',
        totalSteps: 100,
        runs: [{ km: 1, steps: 1300 }],
      }),
    ).toBe(70);
  });
});
