import { bmiBand, calculateBmi, type BmiBand } from '@/logic/bmi';
import { currentAge } from '@/logic/dates';
import { walkingKcal } from '@/logic/energy';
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
  /** Estimated calories from today's steps, leaving out steps taken during recorded runs. */
  walkKcal: number;
  /** Estimated calories from today's recorded runs. */
  runKcal: number;
  targets: Targets;
}

/** Everything worked out from the saved profile and latest weight. Null before onboarding. */
export function usePlan(): Plan | null {
  const profile = useApp((state) => state.profile);
  const settings = useApp((state) => state.settings);
  const kg = useApp((state) => state.weights[0]?.kg);
  const steps = useDay((state) => state.steps);
  const runs = useDay((state) => state.runs);
  const now = useNow();

  if (!profile || kg === undefined) return null;

  const age = currentAge(profile.ageWhenSet, profile.ageSetOn, now);
  const bmi = calculateBmi(kg, profile.heightCm);
  const { heightCm, sex } = profile;
  const walkKcal = walkingKcal({ kg, heightCm, sex, totalSteps: steps, runs });
  const runKcal = runs.reduce((sum, run) => sum + run.kcal, 0);
  return {
    kg,
    age,
    bmi,
    band: bmiBand(bmi, settings.bmiStandard, age),
    lossBlock: weightLossBlock(age, bmi),
    walkKcal,
    runKcal,
    targets: calculateTargets({
      kg,
      age,
      heightCm,
      sex,
      goal: profile.goal,
      activity: profile.activity,
      lossKgPerWeek: settings.lossPace,
      proteinPerKg: settings.proteinPerKg,
      fibrePer1000: settings.fibrePer1000,
      trackedActivityKcal: walkKcal + runKcal,
    }),
  };
}
