import type { Goal, LossPace } from './types';

export const ADULT_AGE = 18;
export const MIN_BMI_FOR_LOSS = 18.5;
export const MAX_LOSS_KG_PER_WEEK = 0.5;

export type LossBlock = 'under-18' | 'low-bmi';

/** Why a weight-loss goal is off the table, or null when it is allowed. */
export function weightLossBlock(age: number, bmi: number): LossBlock | null {
  if (age < ADULT_AGE) return 'under-18';
  if (bmi < MIN_BMI_FOR_LOSS) return 'low-bmi';
  return null;
}

/**
 * The goal actually used for targets. A saved "lose" goal stops applying the moment it
 * becomes unsafe, for example after a new weight entry.
 */
export function effectiveGoal(goal: Goal, age: number, bmi: number): Goal {
  return goal === 'lose' && weightLossBlock(age, bmi) !== null ? 'maintain' : goal;
}

export function clampLossPace(kgPerWeek: number): number {
  return Math.min(Math.max(kgPerWeek, 0), MAX_LOSS_KG_PER_WEEK);
}

/** Public-health advice is usually to lose no more than about 1 kg a week. */
export const FAST_LOSS_KG_PER_WEEK = 1;

/** Whether weight is coming off quickly enough to mention seeing a doctor. */
export function isFastLoss(kgPerWeek: number | null): boolean {
  return kgPerWeek !== null && kgPerWeek < -FAST_LOSS_KG_PER_WEEK;
}

export const LOSS_PACES: readonly LossPace[] = [0.25, 0.5];
