import { bmiBand, calculateBmi, type BmiBand } from './bmi';
import { currentAge } from './dates';
import { walkingKcal } from './energy';
import { weightLossBlock, type LossBlock } from './safety';
import { calculateTargets, type Targets } from './targets';
import type { ActivityLevel, BmiStandard, Goal, Sex } from './types';

export interface PlanInput {
  profile: {
    ageWhenSet: number;
    ageSetOn: string;
    sex: Sex;
    heightCm: number;
    activity: ActivityLevel;
    goal: Goal;
  };
  settings: {
    bmiStandard: BmiStandard;
    lossPace: number;
    proteinPerKg: number | null;
    fibrePer1000: number | null;
  };
  kg: number;
  /** Today's steps, including any taken while a run was recording. */
  steps: number;
  /** Today's recorded runs. */
  runs: readonly { kcal: number; steps: number }[];
  now: Date;
}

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

/** Everything worked out from the profile, the latest weight and today's movement. */
export function makePlan({ profile, settings, kg, steps, runs, now }: PlanInput): Plan {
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
