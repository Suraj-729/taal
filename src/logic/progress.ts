import { shiftDay } from './dates';

export type Metric = 'steps' | 'run' | 'kcal' | 'protein' | 'fibre' | 'water';
export const METRICS: readonly Metric[] = ['steps', 'run', 'kcal', 'protein', 'fibre', 'water'];

/** Days in a chart. */
export type Span = 7 | 30;

/** One day of everything. Null means nothing was recorded, which is not the same as zero. */
export interface DayStats {
  day: string;
  steps: number | null;
  runM: number | null;
  kcal: number | null;
  protein: number | null;
  fibre: number | null;
  waterMl: number | null;
}

const FIELD = {
  steps: 'steps',
  run: 'runM',
  kcal: 'kcal',
  protein: 'protein',
  fibre: 'fibre',
  water: 'waterMl',
} as const satisfies Record<Metric, keyof DayStats>;

/** The days of a chart, oldest first. `back` 1 is the stretch just before the current one. */
export function chartDays(today: string, span: Span, back = 0): string[] {
  const last = shiftDay(today, -span * back);
  return Array.from({ length: span }, (_, index) => shiftDay(last, index - span + 1));
}

export interface Series {
  days: string[];
  /** One for each day. Null where nothing was recorded. */
  values: (number | null)[];
  /** Days with something recorded. */
  recorded: number;
  /** Mean of the recorded days. Null when there are none. */
  average: number | null;
  total: number;
}

/**
 * Empty days are left out of the average instead of dragging it towards zero. So is today, which
 * isn't over yet, unless it is all there is.
 */
export function buildSeries(
  metric: Metric,
  stats: ReadonlyMap<string, DayStats>,
  days: string[],
  today: string,
): Series {
  const values = days.map((day) => stats.get(day)?.[FIELD[metric]] ?? null);
  const known = values.filter((value) => value !== null);
  const finished = values.filter((value, index) => value !== null && days[index] !== today);
  const counted = finished.length > 0 ? finished : known;
  const sum = (list: readonly (number | null)[]) => list.reduce<number>((all, value) => all + (value ?? 0), 0);
  return {
    days,
    values,
    recorded: known.length,
    average: counted.length > 0 ? sum(counted) / counted.length : null,
    total: sum(known),
  };
}

/** The top of the chart: a little above the tallest bar or the goal, whichever is higher. */
export function chartTop(values: readonly (number | null)[], goal: number | null): number {
  const highest = Math.max(0, ...values.map((value) => value ?? 0));
  return Math.max(highest * 1.05, (goal ?? 0) * 1.15, 1);
}

/** Fewer days than this say more about chance than about a change. */
const LEAST_DAYS = 3;
/** Anything closer than this counts as the same. */
const SAME = 0.03;

export interface Comparison {
  /** Positive when it went up. Zero when it is about the same. */
  by: number;
}

/**
 * This stretch against the one before it. Runs compare by distance, everything else by the
 * average day, so a forgotten day changes nothing. Null when either side has too little.
 */
export function compareSeries(metric: Metric, now: Series, before: Series): Comparison | null {
  const [a, b] = metric === 'run' ? [now.total, before.total] : [now.average ?? 0, before.average ?? 0];
  const enough = (series: Series) => (metric === 'run' ? series.total > 0 : series.recorded >= LEAST_DAYS);
  if (!enough(now) || !enough(before)) return null;
  return { by: Math.abs(a - b) <= b * SAME ? 0 : a - b };
}
