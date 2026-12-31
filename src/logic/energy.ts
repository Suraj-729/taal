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

/** A recorded run can include walking. Each part gets its own rule. */
export function recordedKcal(kg: number, runM: number, walkM: number): number {
  return runKcal(kg, runM / 1000) + walkKcal(kg, walkM / 1000);
}

/** A long running stride. Used as a floor, so real strides give more steps, not fewer. */
const RUN_STEP_M = 1.2;

export interface RunStepsInput {
  runM: number;
  walkM: number;
  heightCm: number;
  sex: Sex;
  /** How far the phone's step count rose during the run. Null when it couldn't be read. */
  measured: number | null;
}

/**
 * Steps to leave out of today's walking. The phone's count can arrive late, and any steps
 * missed here would be counted a second time as walking, so distance sets a minimum.
 */
export function stepsDuringRun({ runM, walkM, heightCm, sex, measured }: RunStepsInput): number {
  const leastPossible = runM / RUN_STEP_M + walkM / ((heightCm * STEP_LENGTH_SHARE[sex]) / 100);
  return Math.round(Math.max(leastPossible, measured ?? 0));
}

export interface ActivityInput {
  kg: number;
  heightCm: number;
  sex: Sex;
  /** All steps counted today, including any taken while a run was recording. */
  totalSteps: number;
  runs: readonly { steps: number }[];
}

/** Calories from walking. Steps that belong to a recorded run are left out, never counted twice. */
export function walkingKcal({ kg, heightCm, sex, totalSteps, runs }: ActivityInput): number {
  const runSteps = runs.reduce((sum, run) => sum + run.steps, 0);
  return walkKcal(kg, stepsToKm(totalSteps - runSteps, heightCm, sex));
}
