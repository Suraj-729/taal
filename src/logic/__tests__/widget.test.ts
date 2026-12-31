import { makePlan } from '../plan';
import { widgetData, type WidgetInput } from '../widget';

const input: WidgetInput = {
  profile: {
    ageWhenSet: 25,
    ageSetOn: '2026-12-31',
    sex: 'male',
    heightCm: 172,
    activity: 'runner',
    goal: 'maintain',
  },
  settings: {
    bmiStandard: 'indian',
    lossPace: 0.5,
    proteinPerKg: null,
    fibrePer1000: null,
    stepGoal: 7000,
    waterGoalMl: 2000,
  },
  kg: 68,
  now: new Date(2026, 11, 31, 18, 0),
  steps: 5210,
  stepsKnown: true,
  healthConnect: true,
  runs: [{ kcal: 340, steps: 4700 }],
  waterMl: 1000,
  food: [
    { kcal: 284.4, protein: 5.5, carbs: 41, fat: 10.9, fibre: 2.1 },
    { kcal: 128, protein: 6.2, carbs: 16.9, fat: 4.3, fibre: null },
  ],
  streak: 3,
};

it('gives the widget the same numbers the app shows', () => {
  const plan = makePlan(input);
  const data = widgetData(input);
  expect(data.today).toEqual({
    steps: 5210,
    glasses: 4,
    eaten: 412,
    kcalTarget: plan.targets.kcal,
    burned: Math.round(plan.walkKcal + plan.runKcal),
    protein: 12,
    fibre: 2,
    fibreGoal: plan.targets.fibreG,
  });
  expect(data).toMatchObject({
    day: '2026-12-31', stepGoal: 7000, glassGoal: 8, proteinGoal: 82, streak: 3, dayCounted: false,
  });
});

it('lets steps taken while the app is closed land on the app’s own answer', () => {
  for (const goal of ['lose', 'maintain', 'gain'] as const) {
    const start = { ...input, profile: { ...input.profile, goal } };
    const data = widgetData(start);
    for (const more of [150, 2000, 9000]) {
      const later = widgetData({ ...start, steps: start.steps + more });
      // Each side rounds once, so allow 1.
      expect(Math.abs(data.today.burned + more * data.burnedPerStep - later.today.burned)).toBeLessThan(1.01);
      expect(Math.abs(data.today.kcalTarget + more * data.targetPerStep - later.today.kcalTarget)).toBeLessThan(1.01);
      expect(Math.abs(data.today.fibreGoal + more * data.fibreGoalPerStep - later.today.fibreGoal)).toBeLessThan(1.01);
    }
  }
});

it('prepares a clean new day with the targets of a day without activity', () => {
  const { newDay, today } = widgetData(input);
  const rest = makePlan({ ...input, steps: 0, runs: [] }).targets;
  expect(newDay).toEqual({
    steps: 0, glasses: 0, eaten: 0, burned: 0, protein: 0, fibre: 0,
    kcalTarget: rest.kcal, fibreGoal: rest.fibreG,
  });
  expect(newDay.kcalTarget).toBeLessThan(today.kcalTarget);
});

it('never shows zero steps when nobody is counting', () => {
  const data = widgetData({ ...input, steps: 0, stepsKnown: false });
  expect(data.today.steps).toBeNull();
  expect(data.newDay.steps).toBeNull();
});

it('says whether the streak is already safe for tonight', () => {
  expect(widgetData({ ...input, waterMl: 2000 }).dayCounted).toBe(true);
  expect(widgetData({ ...input, steps: 7000 }).dayCounted).toBe(true);
});
