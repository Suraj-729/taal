import { daysBetween, shiftDay } from './dates';

export const FLOWS = ['spotting', 'light', 'medium', 'heavy'] as const;
export type Flow = (typeof FLOWS)[number];

/** Saved on phones: never change or reuse one. */
export const SYMPTOMS = [
  'cramps',
  'tired',
  'mood',
  'sleep',
  'headache',
  'bloating',
  'skin',
  'hair-loss',
  'hair-growth',
  'pain',
] as const;
export type Symptom = (typeof SYMPTOMS)[number];

export interface DiaryDay {
  flow?: Flow;
  symptoms?: readonly Symptom[];
  /** On the first day of a period: the cycle that began here wasn't written down whole. */
  leftOut?: true;
}

/** Everything written down, by day. */
export type Diary = Readonly<Record<string, DiaryDay>>;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  (list as readonly unknown[]).includes(value);

/** A day with only what is known about it, or null when nothing is left. */
export function tidyDay({ flow, symptoms, leftOut }: DiaryDay): DiaryDay | null {
  const day: DiaryDay = {
    ...(flow && { flow }),
    ...(symptoms && symptoms.length > 0 && { symptoms: SYMPTOMS.filter((each) => symptoms.includes(each)) }),
    // Only a day with bleeding can begin a cycle.
    ...(leftOut && flow && flow !== 'spotting' && { leftOut }),
  };
  return Object.keys(day).length > 0 ? day : null;
}

/** Reads a diary from outside the app. Null when any part of it isn't one. */
export function readDiary(value: unknown): Diary | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const diary: Record<string, DiaryDay> = {};
  for (const [day, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!DAY.test(day) || shiftDay(day, 0) !== day || typeof entry !== 'object' || entry === null) return null;
    const { flow, symptoms, leftOut } = entry as Record<string, unknown>;
    if (flow !== undefined && !isOneOf(FLOWS, flow)) return null;
    if (symptoms !== undefined && !(Array.isArray(symptoms) && symptoms.every((each) => isOneOf(SYMPTOMS, each)))) return null;
    if (leftOut !== undefined && leftOut !== true) return null;
    const tidy = tidyDay({ flow, symptoms: symptoms as Symptom[] | undefined, leftOut });
    if (tidy) diary[day] = tidy;
  }
  return diary;
}

// Periods and cycles

/** Bleeding again after this many days without any begins a new cycle. Our own line. */
const NEW_PERIOD_AFTER = 10;

export interface Period {
  start: string;
  /** The last day with bleeding. */
  end: string;
  /** From the first day to the last, both counted. */
  days: number;
}

const bleeds = (day: DiaryDay | undefined) => day?.flow !== undefined && day.flow !== 'spotting';

/** Oldest first. Spotting doesn't begin a period. */
export function findPeriods(diary: Diary): Period[] {
  const periods: Period[] = [];
  for (const day of Object.keys(diary).filter((each) => bleeds(diary[each])).sort()) {
    const last = periods.at(-1);
    if (last && daysBetween(last.end, day) <= NEW_PERIOD_AFTER) {
      last.end = day;
      last.days = daysBetween(last.start, day) + 1;
    } else {
      periods.push({ start: day, end: day, days: 1 });
    }
  }
  return periods;
}

export interface Cycle {
  start: string;
  /** From the first day of one period to the day before the next. */
  length: number;
  periodDays: number;
  leftOut: boolean;
}

/** Finished cycles, oldest first. The one going on now has no length yet. */
export function findCycles(diary: Diary, periods = findPeriods(diary)): Cycle[] {
  return periods.slice(0, -1).map(({ start, days }, index) => ({
    start,
    length: daysBetween(start, periods[index + 1]!.start),
    periodDays: days,
    leftOut: diary[start]?.leftOut === true,
  }));
}

const counted = (cycles: readonly Cycle[]) => cycles.filter((cycle) => !cycle.leftOut);

export interface CycleFacts {
  count: number;
  shortest: number;
  longest: number;
  /** The middle one, so one very long cycle doesn't move it. */
  typical: number;
}

export function cycleFacts(cycles: readonly Cycle[]): CycleFacts | null {
  const lengths = counted(cycles).map(({ length }) => length).sort((a, b) => a - b);
  const [shortest] = lengths;
  const longest = lengths.at(-1);
  if (shortest === undefined || longest === undefined) return null;
  const half = Math.floor(lengths.length / 2);
  const typical = lengths.length % 2 === 1 ? lengths[half]! : Math.round((lengths[half - 1]! + lengths[half]!) / 2);
  return { count: lengths.length, shortest, longest, typical };
}

// When the next period may start

/** A range from fewer cycles than this would say more about other people than about this one. */
export const CYCLES_NEEDED = 3;
/** Older cycles say less about now. */
const CYCLES_USED = 12;
/** The range holds the next period about 8 times in 10, and less often when cycles differ a lot. */
const OUTSIDE = 0.1;
/** Wider than this isn't an answer. */
const WIDEST_DAYS = 45;
/** Without a period for longer than this, guessing makes no sense, and a doctor should hear of it. */
export const LONG_GAP_DAYS = 90;

/**
 * Where the estimate starts, before this person's own cycles take over: 612,613 cycles were 29.3 days
 * long on average, and one person's own varied by 2.6 days (Bull et al. 2019, PMC6710244). That was
 * measured in people who ovulate regularly, so it gets the weight of half a cycle and no more.
 */
const START = { days: 29.3, spread: 2.6, weight: 0.5, certainty: 1 };

export type NextPeriod =
  | { kind: 'range'; from: string; to: string }
  /** Needs this many more finished cycles. */
  | { kind: 'learning'; left: number }
  /** The cycles differ too much, or this one is already very long. */
  | { kind: 'unclear' };

/**
 * A range for the first day of the next period. Cycle lengths are treated as log-normal with an
 * unknown middle and spread, so a few irregular cycles widen the range at once. Days that already
 * passed without a period are ruled out, which moves and stretches it.
 */
export function nextPeriod(cycles: readonly Cycle[], lastStart: string, today: string): NextPeriod {
  const used = counted(cycles).slice(-CYCLES_USED);
  if (used.length < CYCLES_NEEDED) return { kind: 'learning', left: CYCLES_NEEDED - used.length };
  const passed = daysBetween(lastStart, today);
  if (passed > LONG_GAP_DAYS) return { kind: 'unclear' };

  const logs = used.map(({ length }) => Math.log(length));
  const n = logs.length;
  const mean = logs.reduce((sum, x) => sum + x, 0) / n;
  const squares = logs.reduce((sum, x) => sum + (x - mean) ** 2, 0);
  const startMean = Math.log(START.days);
  const startVariance = (START.spread / START.days) ** 2;
  // The usual update of a normal distribution whose mean and variance are both unknown.
  const weight = START.weight + n;
  const middle = (START.weight * startMean + n * mean) / weight;
  const certainty = START.certainty + n / 2;
  const scatter =
    START.certainty * startVariance + squares / 2 + (START.weight * n * (mean - startMean) ** 2) / (2 * weight);
  const scale = Math.sqrt((scatter * (weight + 1)) / (certainty * weight));
  const freedom = 2 * certainty;

  // It can still start today, so today counts as open.
  const before = passed <= 0 ? 0 : studentBelow((Math.log(passed - 0.5 || 0.5) - middle) / scale, freedom);
  const at = (share: number) =>
    Math.exp(middle + scale * studentQuantile(before + share * (1 - before), freedom));
  const first = Math.max(passed, Math.round(at(OUTSIDE)));
  const last = Math.max(first, Math.round(at(1 - OUTSIDE)));
  if (!Number.isFinite(last) || last - first > WIDEST_DAYS) return { kind: 'unclear' };
  return { kind: 'range', from: shiftDay(lastStart, first), to: shiftDay(lastStart, last) };
}

// What is worth telling a doctor. Sources: the NHS on irregular and missed periods, and the 2023
// international guideline (PMC10505534), which counts any cycle over 90 days as irregular.

const LONG_PERIOD_DAYS = 7;

export type Worth = 'gap' | 'long-period';

export function worthTelling(periods: readonly Period[], today: string): Worth[] {
  const last = periods.at(-1);
  if (!last) return [];
  return [
    ...(daysBetween(last.start, today) > LONG_GAP_DAYS ? (['gap'] as const) : []),
    ...(last.days > LONG_PERIOD_DAYS && daysBetween(last.end, today) <= LONG_GAP_DAYS ? (['long-period'] as const) : []),
  ];
}

/** On how many days each symptom was written down, most often first. */
export function symptomDays(diary: Diary, from: string, to: string): { symptom: Symptom; days: number }[] {
  const days = Object.entries(diary).filter(([day]) => day >= from && day <= to);
  return SYMPTOMS.map((symptom) => ({
    symptom,
    days: days.filter(([, entry]) => entry.symptoms?.includes(symptom)).length,
  }))
    .filter((each) => each.days > 0)
    .sort((a, b) => b.days - a.days);
}

// Calendar

/** The days of a month in rows of seven, Monday first. Null where the month hasn't begun or is over. */
export function monthGrid(month: string): (string | null)[][] {
  const first = `${month}-01`;
  const [year = 0, number = 1] = month.split('-').map(Number);
  const length = new Date(year, number, 0).getDate();
  const lead = (new Date(year, number - 1, 1).getDay() + 6) % 7;
  const cells = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length }, (_, index) => shiftDay(first, index)),
  ];
  const rows: (string | null)[][] = [];
  for (let at = 0; at < cells.length; at += 7) {
    const row = cells.slice(at, at + 7);
    rows.push([...row, ...Array.from({ length: 7 - row.length }, () => null)]);
  }
  return rows;
}

export const monthOf = (day: string) => day.slice(0, 7);

export function shiftMonth(month: string, by: number): string {
  const [year = 0, number = 1] = month.split('-').map(Number);
  const date = new Date(year, number - 1 + by, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

// Student's t distribution

/** Lanczos' approximation. */
function logGamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let sum = 1.000000000190015;
  c.forEach((each, index) => (sum += each / (x + 1 + index)));
  const t = x + 5.5;
  return (x + 0.5) * Math.log(t) - t + Math.log((2.5066282746310005 * sum) / x);
}

/** The regularised incomplete beta function, by its continued fraction. */
function incompleteBeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - incompleteBeta(b, a, 1 - x);
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)) / a;
  const keep = (value: number) => (Math.abs(value) < 1e-300 ? 1e-300 : value);
  let c = 1;
  let d = 1 / keep(1 - ((a + b) * x) / (a + 1));
  let result = d;
  for (let m = 1; m < 300; m++) {
    for (const step of [
      (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)),
      (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1)),
    ]) {
      d = 1 / keep(1 + step * d);
      c = keep(1 + step / c);
      result *= d * c;
    }
    if (Math.abs(d * c - 1) < 1e-12) break;
  }
  return front * result;
}

/** The share of Student's t distribution below a value. */
export function studentBelow(t: number, freedom: number): number {
  const tail = incompleteBeta(freedom / 2, 0.5, freedom / (freedom + t * t)) / 2;
  return t > 0 ? 1 - tail : tail;
}

export function studentQuantile(share: number, freedom: number): number {
  let low = -1000;
  let high = 1000;
  for (let i = 0; i < 80; i++) {
    const half = (low + high) / 2;
    if (studentBelow(half, freedom) < share) low = half;
    else high = half;
  }
  return (low + high) / 2;
}
