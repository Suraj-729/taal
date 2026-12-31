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

export interface GoalProgress {
  /** Each from 0 to 1. */
  steps: number;
  water: number;
  /** Average of the goals, from 0 to 1. */
  overall: number;
  allDone: boolean;
}

const share = (value: number, goal: number) =>
  goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0;

export function goalProgress(totals: DayTotals, goals: DayGoals): GoalProgress {
  const steps = share(totals.steps, goals.stepGoal);
  const water = share(totals.waterMl, goals.waterGoalMl);
  return { steps, water, overall: (steps + water) / 2, allDone: steps === 1 && water === 1 };
}

/** One goal is enough to keep a streak. Asking for all of them would punish ordinary days. */
export function countsForStreak(totals: DayTotals, goals: DayGoals): boolean {
  return totals.steps >= goals.stepGoal || totals.waterMl >= goals.waterGoalMl;
}
