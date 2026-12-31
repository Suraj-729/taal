export const GLASS_ML = 250;
export const STEP_GOAL = { min: 2000, max: 20_000, step: 500, default: 7000 } as const;
export const WATER_GOAL_ML = { min: 1000, max: 4000, step: GLASS_ML, default: 2000 } as const;

export interface DayGoals {
  stepGoal: number;
  waterGoalMl: number;
}

export interface DayTotals {
  steps: number;
  waterMl: number;
}

export interface FoodGoals {
  proteinG: number;
  fibreG: number;
}

export interface GoalProgress {
  /** Each from 0 to 1. */
  steps: number;
  water: number;
  protein: number;
  fibre: number;
  /** Average of the goals, from 0 to 1. */
  overall: number;
  allDone: boolean;
}

/** How far along a goal is, from 0 to 1. */
export const share = (value: number, goal: number) =>
  goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0;

/**
 * Food goals are whole grams on screen, so half a gram short already reads as done.
 * Calories are left out on purpose: they are a guide, and eating more is never a win to chase.
 */
export const foodShare = (value: number, goal: number) => share(Math.round(value), goal);

export function goalProgress(
  totals: DayTotals & { protein: number; fibre: number },
  goals: DayGoals & FoodGoals,
): GoalProgress {
  const parts = {
    steps: share(totals.steps, goals.stepGoal),
    water: share(totals.waterMl, goals.waterGoalMl),
    protein: foodShare(totals.protein, goals.proteinG),
    fibre: foodShare(totals.fibre, goals.fibreG),
  };
  const all = Object.values(parts);
  return {
    ...parts,
    overall: all.reduce((sum, part) => sum + part, 0) / all.length,
    allDone: all.every((part) => part === 1),
  };
}

/** One goal is enough to keep a streak. Asking for all of them would punish ordinary days. */
export function countsForStreak(totals: DayTotals, goals: DayGoals): boolean {
  return totals.steps >= goals.stepGoal || totals.waterMl >= goals.waterGoalMl;
}
