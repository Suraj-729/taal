import { calculateTargets } from '@/logic/targets';
import type { Goal } from '@/logic/types';

import { calorieMath } from '../targetMath';

const goals: Goal[] = ['lose', 'maintain', 'gain'];

it('always adds up to the target on screen', () => {
  for (const goal of goals) {
    for (let kg = 45; kg < 160; kg += 0.5) {
      for (const lossKgPerWeek of [0.25, 0.5]) {
        const targets = calculateTargets({
          kg,
          heightCm: 171,
          age: 33,
          sex: 'female',
          goal,
          activity: 'light',
          lossKgPerWeek,
          trackedActivityKcal: 0,
          proteinPerKg: null,
          fibrePer1000: null,
        });
        const sum = calorieMath(targets).reduce((total, row) => total + row.amount, 0);
        expect(sum).toBe(targets.kcal);
      }
    }
  }
});
