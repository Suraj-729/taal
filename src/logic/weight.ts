import { daysBetween, shiftDay } from './dates';

/** Weight moves up and down with water and food. A week is long enough to smooth that out. */
const AVERAGE_DAYS = 7;

export interface WeighIn {
  day: string;
  kg: number;
}

export interface TrendPoint extends WeighIn {
  /** Mean of the weigh-ins in the 7 days up to and including this one. */
  average: number;
}

/** Oldest first, whatever order the weigh-ins come in. */
export function weightTrend(entries: readonly WeighIn[]): TrendPoint[] {
  const sorted = [...entries].sort((a, b) => (a.day < b.day ? -1 : 1));
  return sorted.map((entry, index) => {
    const since = shiftDay(entry.day, -(AVERAGE_DAYS - 1));
    let sum = 0;
    let count = 0;
    for (let i = index; i >= 0 && sorted[i]!.day >= since; i--) {
      sum += sorted[i]!.kg;
      count += 1;
    }
    return { ...entry, average: sum / count };
  });
}

export interface WeightChange {
  /** Negative when the average went down. */
  kg: number;
  days: number;
}

/** How the average moved between the first and last weigh-in shown. Null with nothing to compare. */
export function weightChange(trend: readonly TrendPoint[]): WeightChange | null {
  const first = trend[0];
  const last = trend.at(-1);
  if (!first || !last || first === last) return null;
  return { kg: last.average - first.average, days: daysBetween(first.day, last.day) };
}

const RATE_DAYS = 28;
const RATE_LEAST_DAYS = 14;

/**
 * Kilograms a week over the last four weeks. Null until there are two weeks to go on, because
 * a few days say more about dinner than about weight.
 */
export function weeklyRate(trend: readonly TrendPoint[], today: string): number | null {
  const change = weightChange(trend.filter(({ day }) => day >= shiftDay(today, -RATE_DAYS)));
  if (!change || change.days < RATE_LEAST_DAYS) return null;
  return (change.kg / change.days) * 7;
}

export interface Axis {
  min: number;
  max: number;
  /** Where to draw lines, lowest first. */
  ticks: number[];
}

/** A tidy scale around the values, never so tight that a glass of water looks like a cliff. */
export function weightAxis(values: readonly number[], least: number): Axis {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const spare = Math.max(0, least - (high - low)) / 2;
  const from = low - spare;
  const to = high + spare;
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((s) => (to - from) / s <= 4) ?? 100;
  const min = Math.floor(from / step + 1e-9) * step;
  const max = Math.ceil(to / step - 1e-9) * step;
  const ticks = [];
  for (let tick = min; tick <= max + 1e-9; tick += step) ticks.push(Number(tick.toFixed(2)));
  return { min, max, ticks };
}
