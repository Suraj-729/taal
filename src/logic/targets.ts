import { calculateBmi } from './bmi';
import { calculateBmr, dailyBurn, type BodyInput } from './energy';
import { clampLossPace, effectiveGoal } from './safety';
import type { ActivityLevel, Goal } from './types';

/** Usual approximation for the energy in 1 kg of body weight. */
export const KCAL_PER_KG = 7700;
export const GAIN_KG_PER_WEEK = 0.25;

export const PROTEIN_G_PER_KG: Record<ActivityLevel, number> = {
  light: 0.83,
  runner: 1.2,
  strength: 1.6,
};
export const DEFAULT_FIBRE_G_PER_1000_KCAL = 15;

export const PROTEIN_LIMITS = { min: 0.8, max: 2.2, step: 0.1 } as const;
export const FIBRE_LIMITS = { min: 10, max: 20, step: 1 } as const;

export interface TargetInput extends BodyInput {
  goal: Goal;
  activity: ActivityLevel;
  lossKgPerWeek: number;
  trackedActivityKcal: number;
  /** Null means "use the default for this activity level". */
  proteinPerKg: number | null;
  /** Null means "use the default". */
  fibrePer1000: number | null;
}

export interface Targets {
  bmr: number;
  burn: number;
  /** The part of the burn that came from tracked activity. */
  tracked: number;
  /** The goal after safety rules. */
  goal: Goal;
  /** Negative for a deficit, positive for a surplus, before the BMR floor. */
  adjustment: number;
  kcal: number;
  /** True when the BMR floor raised the calorie target. */
  heldAtBmr: boolean;
  proteinPerKg: number;
  proteinG: number;
  fibrePer1000: number;
  fibreG: number;
}

function goalAdjustment(goal: Goal, lossKgPerWeek: number): number {
  if (goal === 'lose') return -(clampLossPace(lossKgPerWeek) * KCAL_PER_KG) / 7;
  if (goal === 'gain') return (GAIN_KG_PER_WEEK * KCAL_PER_KG) / 7;
  return 0;
}

export function calculateTargets(input: TargetInput): Targets {
  const bmr = calculateBmr(input);
  const burn = dailyBurn(bmr, input.trackedActivityKcal);
  const goal = effectiveGoal(input.goal, input.age, calculateBmi(input.kg, input.heightCm));
  const adjustment = goalAdjustment(goal, input.lossKgPerWeek);
  const wanted = burn + adjustment;
  // Round up so the whole number on screen is never below BMR either.
  const kcal = Math.max(Math.round(wanted), Math.ceil(bmr));
  const proteinPerKg = input.proteinPerKg ?? PROTEIN_G_PER_KG[input.activity];
  const fibrePer1000 = input.fibrePer1000 ?? DEFAULT_FIBRE_G_PER_1000_KCAL;

  return {
    bmr,
    burn,
    tracked: Math.max(0, input.trackedActivityKcal),
    goal,
    adjustment,
    kcal,
    heldAtBmr: wanted < bmr,
    proteinPerKg,
    proteinG: Math.round(input.kg * proteinPerKg),
    fibrePer1000,
    fibreG: Math.round((kcal / 1000) * fibrePer1000),
  };
}
