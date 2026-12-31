import { shiftDay } from './dates';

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
