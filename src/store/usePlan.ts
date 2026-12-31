import { bmiBand, calculateBmi, type BmiBand } from '@/logic/bmi';
import { currentAge } from '@/logic/dates';
import { trackedActivityKcal } from '@/logic/energy';
import { weightLossBlock, type LossBlock } from '@/logic/safety';
import { calculateTargets, type Targets } from '@/logic/targets';

import { useApp } from './app';
import { useDay } from './day';
import { useNow } from './useNow';

export interface Plan {
  kg: number;
  age: number;
  bmi: number;
  /** Null under 18, where adult bands do not apply. */
  band: BmiBand | null;
  lossBlock: LossBlock | null;
  /** Estimated calories from today's steps. */
  walkKcal: number;
  targets: Targets;
}

/** Everything worked out from the saved profile and latest weight. Null before onboarding. */
export function usePlan(): Plan | null {
  const profile = useApp((state) => state.profile);
  const settings = useApp((state) => state.settings);
  const kg = useApp((state) => state.weights[0]?.kg);
  const steps = useDay((state) => state.steps);
  const now = useNow();

  if (!profile || kg === undefined) return null;

  const age = currentAge(profile.ageWhenSet, profile.ageSetOn, now);
  const bmi = calculateBmi(kg, profile.heightCm);
  const walkKcal = trackedActivityKcal({
    kg,
    heightCm: profile.heightCm,
    sex: profile.sex,
    totalSteps: steps,
    runs: [],
  });
  return {
    kg,
    age,
    bmi,
    band: bmiBand(bmi, settings.bmiStandard, age),
    lossBlock: weightLossBlock(age, bmi),
    walkKcal,
    targets: calculateTargets({
      kg,
      age,
      heightCm: profile.heightCm,
      sex: profile.sex,
      goal: profile.goal,
      activity: profile.activity,
      lossKgPerWeek: settings.lossPace,
      proteinPerKg: settings.proteinPerKg,
      fibrePer1000: settings.fibrePer1000,
      trackedActivityKcal: walkKcal,
    }),
  };
}
