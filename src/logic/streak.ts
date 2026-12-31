import { shiftDay } from './dates';
import { countsForStreak, type DayGoals, type DayTotals } from './goals';

export interface DayWithGoals extends DayTotals {
  day: string;
  /** The goals that were set on that day. Null when none were saved. */
  stepGoal: number | null;
  waterGoalMl: number | null;
}

/** The days that count, each judged by its own goals. Today, and days without any, use `goals`. */
export function countedDays(
  days: readonly DayWithGoals[],
  goals: DayGoals,
  today: string,
): Set<string> {
  const own = ({ day, stepGoal, waterGoalMl }: DayWithGoals) =>
    day === today || stepGoal === null || waterGoalMl === null ? goals : { stepGoal, waterGoalMl };
  return new Set(days.filter((day) => countsForStreak(day, own(day))).map(({ day }) => day));
}

/**
 * Days in a row up to today. A day still in progress never breaks a streak: until today
 * counts, the streak is the run that ended yesterday.
 */
export function streakLength(countedDays: ReadonlySet<string>, today: string): number {
  let day = countedDays.has(today) ? today : shiftDay(today, -1);
  let length = 0;
  while (countedDays.has(day)) {
    length += 1;
    day = shiftDay(day, -1);
  }
  return length;
}

/** The most days in a row ever, and the last of them. The earliest wins a tie. */
export function longestStreak(counted: ReadonlySet<string>): { length: number; until: string } | null {
  let best: { length: number; until: string } | null = null;
  let length = 0;
  let previous: string | null = null;
  for (const day of [...counted].sort()) {
    length = previous !== null && shiftDay(previous, 1) === day ? length + 1 : 1;
    if (!best || length > best.length) best = { length, until: day };
    previous = day;
  }
  return best;
}
