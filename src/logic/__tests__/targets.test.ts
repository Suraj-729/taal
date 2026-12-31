import { calculateBmi } from '../bmi';
import { effectiveGoal, weightLossBlock } from '../safety';
import { calculateTargets, type TargetInput } from '../targets';
import type { ActivityLevel, Goal, Sex } from '../types';

const base: TargetInput = {
  kg: 80,
  heightCm: 175,
  age: 30,
  sex: 'male',
  goal: 'maintain',
  activity: 'light',
  lossKgPerWeek: 0.5,
  trackedActivityKcal: 0,
  proteinPerKg: null,
  fibrePer1000: null,
};

describe('weight-loss safety', () => {
  it('blocks a loss goal under 18 and below BMI 18.5', () => {
    expect(weightLossBlock(17, 30)).toBe('under-18');
    expect(weightLossBlock(18, 18.49)).toBe('low-bmi');
    expect(weightLossBlock(18, 18.5)).toBeNull();
  });

  it('turns an unsafe saved goal into maintain', () => {
    expect(effectiveGoal('lose', 17, 30)).toBe('maintain');
    expect(effectiveGoal('lose', 30, 18)).toBe('maintain');
    expect(effectiveGoal('lose', 30, 27)).toBe('lose');
    expect(effectiveGoal('gain', 16, 18)).toBe('gain');
  });
});

describe('calorie target', () => {
  it('is the daily burn when maintaining', () => {
    // BMR 1748.75, burn 2098.5
    expect(calculateTargets(base).kcal).toBe(2099);
  });

  it('subtracts 550 kcal for 0.5 kg a week, held at BMR', () => {
    const active = calculateTargets({ ...base, goal: 'lose', trackedActivityKcal: 400 });
    expect(active.adjustment).toBe(-550);
    expect(active.kcal).toBe(1949);
    expect(active.heldAtBmr).toBe(false);

    const resting = calculateTargets({ ...base, goal: 'lose' });
    expect(resting.kcal).toBe(1749);
    expect(resting.heldAtBmr).toBe(true);
  });

  it('never plans for more than 0.5 kg a week, whatever is stored', () => {
    const plan = calculateTargets({ ...base, goal: 'lose', lossKgPerWeek: 2 });
    expect(plan.adjustment).toBe(-550);
  });

  it('adds 275 kcal when gaining', () => {
    expect(calculateTargets({ ...base, goal: 'gain' }).kcal).toBe(2374);
  });

  it('holds every safety rule across a wide sweep of bodies', () => {
    const goals: Goal[] = ['lose', 'maintain', 'gain'];
    const sexes: Sex[] = ['male', 'female'];
    for (let kg = 30; kg <= 250; kg += 11) {
      for (let heightCm = 120; heightCm <= 220; heightCm += 10) {
        for (const age of [13, 17, 18, 45, 90]) {
          for (const sex of sexes) {
            for (const goal of goals) {
              const plan = calculateTargets({ ...base, kg, heightCm, age, sex, goal });
              const unsafe = age < 18 || calculateBmi(kg, heightCm) < 18.5;
              expect(plan.kcal).toBeGreaterThanOrEqual(plan.bmr);
              expect(plan.adjustment).toBeGreaterThanOrEqual(-550);
              if (unsafe) expect(plan.goal).not.toBe('lose');
            }
          }
        }
      }
    }
  });
});

describe('protein and fibre', () => {
  it.each<[ActivityLevel, number]>([
    ['light', 66],
    ['runner', 96],
    ['strength', 128],
  ])('protein for %s at 80 kg is %p g', (activity, grams) => {
    expect(calculateTargets({ ...base, activity }).proteinG).toBe(grams);
  });

  it('uses the edited values when set', () => {
    const plan = calculateTargets({ ...base, proteinPerKg: 1, fibrePer1000: 12 });
    expect(plan.proteinG).toBe(80);
    expect(plan.fibreG).toBe(25);
  });

  it('sets fibre at 15 g per 1000 kcal', () => {
    expect(calculateTargets(base).fibreG).toBe(31);
  });
});
