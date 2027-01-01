/** Calendar day in the phone's own time zone, as YYYY-MM-DD. */
export function localDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Moves a YYYY-MM-DD day by whole calendar days. */
export function shiftDay(day: string, by: number): string {
  const [year, month, date] = parseDay(day);
  return localDay(new Date(year, month - 1, date + by));
}

export function startOfDay(day: string): Date {
  const [year, month, date] = parseDay(day);
  return new Date(year, month - 1, date);
}

/** Whole calendar days from one day to a later one. */
export function daysBetween(from: string, to: string): number {
  // Rounding absorbs the hour a clock change adds or removes.
  return Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000);
}

function parseDay(day: string): [number, number, number] {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return [year, month, date];
}

/** Age is stored with the day it was entered, so it keeps counting up by itself. */
export function currentAge(ageWhenSet: number, setOn: string, now: Date): number {
  const [year, month, day] = parseDay(setOn);
  const beforeAnniversary =
    now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day);
  const years = now.getFullYear() - year - (beforeAnniversary ? 1 : 0);
  return ageWhenSet + Math.max(0, years);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDay(day: string, today: string): string {
  if (day === today) return 'Today';
  const [year, month, date] = parseDay(day);
  const [thisYear] = parseDay(today);
  const base = `${date} ${MONTHS[month - 1]}`;
  return year === thisYear ? base : `${base} ${year}`;
}

/** A full date for paper, where "Today" would mean nothing: 12 Jan 2027. */
export function formatDate(day: string): string {
  const [year, month, date] = parseDay(day);
  return `${date} ${MONTHS[month - 1]} ${year}`;
}

/** Time of day, like 6:05 am. */
export function formatClock(at: number): string {
  const date = new Date(at);
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? 'am' : 'pm'}`;
}

/** Minutes after midnight as a time of day, like 2:30 pm. */
export function formatMinute(minute: number): string {
  const [hours, minutes] = [Math.floor(minute / 60) % 24, minute % 60];
  const past = minutes === 0 ? '' : `:${String(minutes).padStart(2, '0')}`;
  return `${hours % 12 || 12}${past} ${hours < 12 ? 'am' : 'pm'}`;
}

export function dayPart(now: Date): 'Morning' | 'Afternoon' | 'Evening' {
  const hour = now.getHours();
  if (hour < 12) return 'Morning';
  return hour < 17 ? 'Afternoon' : 'Evening';
}
