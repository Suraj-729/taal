import { calculateTargets } from '@/logic/targets';
import type { Goal } from '@/logic/types';

import { calorieMath } from '../targetMath';

const goals: Goal[] = ['lose', 'maintain', 'gain'];

it('always adds up to the target on screen', () => {
  for (const goal of goals) {
    for (let kg = 45; kg < 160; kg += 0.5) {
      for (const trackedActivityKcal of [0, 187.4, 640]) {
        const lossKgPerWeek = 0.5;
        const targets = calculateTargets({
          kg,
          heightCm: 171,
          age: 33,
          sex: 'female',
          goal,
          activity: 'light',
          lossKgPerWeek,
          trackedActivityKcal,
          proteinPerKg: null,
          fibrePer1000: null,
        });
        for (const runKcal of [0, trackedActivityKcal / 3, trackedActivityKcal]) {
          const rows = calorieMath(targets, runKcal);
          const has = (label: string) => rows.some((row) => row.label === label);
          expect(rows.reduce((total, row) => total + row.amount, 0)).toBe(targets.kcal);
          expect(rows.every((row) => row.label !== 'Runs today' || row.amount > 0)).toBe(true);
          expect(has('Runs today')).toBe(runKcal > 0);
          expect(has('Walking today')).toBe(trackedActivityKcal > runKcal);
        }
      }
    }
  }
});
