import { shiftDay } from './dates';
import { countsForStreak, type DayGoals } from './goals';
import type { DayWithGoals } from './streak';

/** One day as badges see it. */
export interface BadgeDay extends DayWithGoals {
  /** All four goals were done. */
  allGoals: boolean;
  foodLogged: boolean;
  /** Metres of each finished run. */
  runs: readonly number[];
}

/** What a badge counts. Nothing here is about weight or about eating less. */
export type Counter =
  | 'runs'
  | 'longestRunM'
  | 'totalRunM'
  | 'stepDays'
  | 'mostSteps'
  | 'streak'
  | 'waterDays'
  | 'foodDays'
  | 'fullDays';

export interface Badge {
  id: string;
  name: string;
  how: string;
  counter: Counter;
  goal: number;
}

/** The ids are saved on phones, so never change one or use it again for something else. */
export const BADGES = [
  { id: 'run-1', name: 'First beat', how: 'Finish a run', counter: 'runs', goal: 1 },
  { id: 'run-10', name: 'Encore', how: 'Finish 10 runs', counter: 'runs', goal: 10 },
  { id: 'run-5k', name: 'High five', how: 'Run 5 km in one go', counter: 'longestRunM', goal: 5000 },
  { id: 'run-10k', name: 'Perfect ten', how: 'Run 10 km in one go', counter: 'longestRunM', goal: 10_000 },
  { id: 'run-42k', name: 'Slow marathon', how: 'Run 42.2 km, all runs together', counter: 'totalRunM', goal: 42_195 },
  { id: 'steps-goal', name: 'On the beat', how: 'Reach your step goal', counter: 'stepDays', goal: 1 },
  { id: 'steps-10k', name: 'Five digits', how: 'Take 10,000 steps in a day', counter: 'mostSteps', goal: 10_000 },
  { id: 'streak-3', name: 'Hat-trick', how: 'Keep a streak for 3 days', counter: 'streak', goal: 3 },
  { id: 'streak-7', name: 'Full week', how: 'Keep a streak for 7 days', counter: 'streak', goal: 7 },
  { id: 'streak-30', name: 'Full moon', how: 'Keep a streak for 30 days', counter: 'streak', goal: 30 },
  { id: 'water-7', name: 'Well watered', how: 'Reach your water goal on 7 days', counter: 'waterDays', goal: 7 },
  { id: 'food-7', name: 'Good taste', how: 'Log food on 7 days', counter: 'foodDays', goal: 7 },
  { id: 'full-1', name: 'Blob burst', how: 'Fill the whole blob in one day', counter: 'fullDays', goal: 1 },
] as const satisfies readonly Badge[];

export type BadgeId = (typeof BADGES)[number]['id'];

export interface BadgeStanding {
  id: BadgeId;
  /** How far along, in the badge's own unit. */
  value: number;
  /** The day it was reached. Null until then. */
  day: string | null;
}

/**
 * Goes through every day in order and notes when each badge was reached. Days are judged by the
 * goals set on that day; today, and days without any, use `goals`.
 */
export function badgeStandings(days: readonly BadgeDay[], goals: DayGoals, today: string): BadgeStanding[] {
  const inOrder = [...days].sort((a, b) => (a.day < b.day ? -1 : 1));
  const counters: Record<Counter, number> = {
    runs: 0, longestRunM: 0, totalRunM: 0, stepDays: 0, mostSteps: 0, streak: 0, waterDays: 0, foodDays: 0, fullDays: 0,
  };
  const reached = new Map<string, string>();
  let inARow = 0;
  let lastCounted: string | null = null;

  for (const day of inOrder) {
    const own =
      day.day === today || day.stepGoal === null || day.waterGoalMl === null
        ? goals
        : { stepGoal: day.stepGoal, waterGoalMl: day.waterGoalMl };
    for (const metres of day.runs) {
      counters.runs += 1;
      counters.totalRunM += metres;
      counters.longestRunM = Math.max(counters.longestRunM, metres);
    }
    if (day.steps >= own.stepGoal) counters.stepDays += 1;
    if (day.waterMl >= own.waterGoalMl) counters.waterDays += 1;
    if (day.foodLogged) counters.foodDays += 1;
    if (day.allGoals) counters.fullDays += 1;
    counters.mostSteps = Math.max(counters.mostSteps, day.steps);
    if (countsForStreak(day, own)) {
      inARow = lastCounted !== null && shiftDay(lastCounted, 1) === day.day ? inARow + 1 : 1;
      lastCounted = day.day;
      counters.streak = Math.max(counters.streak, inARow);
    }
    for (const badge of BADGES) {
      if (!reached.has(badge.id) && counters[badge.counter] >= badge.goal) reached.set(badge.id, day.day);
    }
  }
  return BADGES.map(({ id, counter }) => ({ id, value: counters[counter], day: reached.get(id) ?? null }));
}

export const badgeOf = (id: BadgeId): Badge => BADGES.find((badge) => badge.id === id)!;

/** The closest ones still to come, nearest first. */
export function nextBadges(
  standings: readonly BadgeStanding[],
  earned: ReadonlySet<string>,
  most: number,
): BadgeStanding[] {
  const share = ({ id, value }: BadgeStanding) => value / badgeOf(id).goal;
  return standings
    .filter(({ id }) => !earned.has(id))
    .sort((a, b) => share(b) - share(a))
    .slice(0, most);
}

/** The outline of a badge: a circle with soft bumps, inside a box of the given size. */
export function badgeShape(bumps: number, depth: number, size: number): string {
  const middle = size / 2;
  const radius = middle / (1 + depth);
  const corners = Math.max(48, bumps * 16);
  const points = Array.from({ length: corners }, (_, i) => {
    const angle = (i / corners) * 2 * Math.PI - Math.PI / 2;
    const out = radius * (1 + depth * Math.cos(bumps * (angle + Math.PI / 2)));
    return `${(middle + out * Math.cos(angle)).toFixed(2)} ${(middle + out * Math.sin(angle)).toFixed(2)}`;
  });
  return `M${points.join('L')}Z`;
}
