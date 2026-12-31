import type { Sex } from './types';

export const SEDENTARY_FACTOR = 1.2;
const RUN_KCAL_PER_KG_KM = 1.0;
const WALK_KCAL_PER_KG_KM = 0.5;
/** Common step-length estimate as a share of height. */
const STEP_LENGTH_SHARE: Record<Sex, number> = { male: 0.415, female: 0.413 };

export interface BodyInput {
  kg: number;
  heightCm: number;
  age: number;
  sex: Sex;
}

/** Mifflin-St Jeor resting energy, kcal per day. */
export function calculateBmr({ kg, heightCm, age, sex }: BodyInput): number {
  return 10 * kg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161);
}

/**
 * BMR at a flat sedentary factor plus activity the app measured. There is deliberately no
 * activity-level argument: a higher multiplier on top would count the same exercise twice.
 */
export function dailyBurn(bmr: number, trackedActivityKcal: number): number {
  return bmr * SEDENTARY_FACTOR + Math.max(0, trackedActivityKcal);
}

export function runKcal(kg: number, km: number): number {
  return RUN_KCAL_PER_KG_KM * kg * Math.max(0, km);
}

export function walkKcal(kg: number, km: number): number {
  return WALK_KCAL_PER_KG_KM * kg * Math.max(0, km);
}

export function stepsToKm(steps: number, heightCm: number, sex: Sex): number {
  return (Math.max(0, steps) * heightCm * STEP_LENGTH_SHARE[sex]) / 100_000;
}

export interface ActivityInput {
  kg: number;
  heightCm: number;
  sex: Sex;
  /** All steps counted today, including any taken while a run was recording. */
  totalSteps: number;
  runs: readonly { km: number; steps: number }[];
}

/** Runs count as runs. Only the steps left over are counted as walking. */
export function trackedActivityKcal({ kg, heightCm, sex, totalSteps, runs }: ActivityInput): number {
  const runKm = runs.reduce((sum, run) => sum + run.km, 0);
  const runSteps = runs.reduce((sum, run) => sum + run.steps, 0);
  const walkSteps = Math.max(0, totalSteps - runSteps);
  return runKcal(kg, runKm) + walkKcal(kg, stepsToKm(walkSteps, heightCm, sex));
}
