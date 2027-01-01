import { calculateBmi, formatBmi } from './bmi';
import { cycleFacts, findCycles, findPeriods, symptomDays, type Diary, type Symptom } from './cycle';
import { daysBetween, formatDate, shiftDay } from './dates';
import type { DayStats } from './progress';
import { formatHeight, formatWeight, formatWhole, type HeightUnit, type WeightUnit } from './units';

export const STRETCHES = [3, 6, 12] as const;
/** In months, counted as 91 days for each three. */
export type Stretch = (typeof STRETCHES)[number];

export const firstDayOf = (today: string, stretch: Stretch) => shiftDay(today, 1 - Math.round((stretch * 364) / 12));

export const PARTS = ['cycle', 'activity', 'food', 'weight'] as const;
export type Part = (typeof PARTS)[number];

/** Short enough to stay on the page. */
export const QUESTIONS_MAX = 600;

export interface DoctorInput {
  today: string;
  stretch: Stretch;
  name: string;
  age: number;
  heightCm: number;
  heightUnit: HeightUnit;
  weightUnit: WeightUnit;
  /** What the person wants on it. A part without anything to say is left out by itself. */
  parts: ReadonlySet<Part>;
  /** Null when there is none, or it is locked. */
  diary: Diary | null;
  days: readonly DayStats[];
  /** Newest first. */
  weights: readonly { day: string; kg: number }[];
  questions: string;
}

export interface Fact {
  label: string;
  value: string;
}

export interface Section {
  part: Part;
  title: string;
  facts: Fact[];
  /** Finished cycles, newest first. */
  cycles?: { start: string; length: number; periodDays: number; leftOut: boolean }[];
  symptoms?: { symptom: Symptom; days: number }[];
  note?: string;
}

export interface DoctorPage {
  name: string;
  about: string;
  from: string;
  to: string;
  sections: Section[];
  questions: string;
}

const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
const span = (values: readonly number[]) => {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  return low === high ? days(low) : `${low} to ${days(high)}`;
};
const known = (values: readonly (number | null | undefined)[]) =>
  values.filter((value): value is number => typeof value === 'number');
const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

function cycleSection(diary: Diary, from: string, today: string): Section | null {
  const periods = findPeriods(diary);
  const inside = periods.filter(({ end }) => end >= from);
  const symptoms = symptomDays(diary, from, today);
  if (inside.length === 0 && symptoms.length === 0) return null;
  const last = periods.at(-1);
  // A cycle belongs to the stretch it ended in.
  const cycles = findCycles(diary, periods).filter(({ start, length }) => shiftDay(start, length) >= from);
  const facts = cycleFacts(cycles);
  return {
    part: 'cycle',
    title: 'Cycle',
    facts: [
      ...(last
        ? [{ label: 'Last period began', value: `${formatDate(last.start)}, ${days(daysBetween(last.start, today))} ago` }]
        : []),
      ...(facts
        ? [
            { label: 'Finished cycles', value: String(facts.count) },
            { label: 'Cycle length', value: span([facts.shortest, facts.longest]) },
            ...(facts.count > 1 ? [{ label: 'Middle cycle', value: days(facts.typical) }] : []),
          ]
        : []),
      ...(inside.length > 0 ? [{ label: 'Length of a period', value: span(inside.map((each) => each.days)) }] : []),
    ],
    cycles: cycles.reverse(),
    symptoms,
    note: 'Day 1 is the first day of bleeding, without spotting. Days that weren’t written down don’t show.',
  };
}

function activitySection(stats: readonly DayStats[]): Section | null {
  const steps = known(stats.map((day) => day.steps));
  const runs = known(stats.map((day) => day.runM)).filter((m) => m > 0);
  if (steps.length === 0 && runs.length === 0) return null;
  return {
    part: 'activity',
    title: 'Moving',
    facts: [
      ...(steps.length > 0
        ? [{ label: 'Steps on an average day', value: `${formatWhole(mean(steps))}, from ${days(steps.length)}` }]
        : []),
      ...(runs.length > 0
        ? [{ label: 'Recorded runs and walks', value: `${(runs.reduce((a, b) => a + b, 0) / 1000).toFixed(1)} km on ${days(runs.length)}` }]
        : []),
    ],
    note: 'Steps are counted by the phone, so time without it is missing.',
  };
}

function foodSection(stats: readonly DayStats[]): Section | null {
  const eaten = stats.filter((day) => day.kcal !== null && day.kcal > 0);
  if (eaten.length === 0) return null;
  const average = (pick: (day: DayStats) => number | null) => formatWhole(mean(known(eaten.map(pick))));
  return {
    part: 'food',
    title: 'Food',
    facts: [
      { label: 'Days with food written down', value: String(eaten.length) },
      { label: 'Energy on those days', value: `about ${average((day) => day.kcal)} kcal` },
      { label: 'Protein', value: `about ${average((day) => day.protein)} g` },
      { label: 'Fibre', value: `about ${average((day) => day.fibre)} g` },
    ],
    note: 'Averages from a food list and rough portions. Forgotten meals make them too low.',
  };
}

function weightSection(input: DoctorInput, from: string): Section | null {
  const inside = input.weights.filter(({ day }) => day >= from);
  const latest = inside[0] ?? input.weights[0];
  if (!latest) return null;
  const earliest = inside.at(-1);
  const text = ({ day, kg }: { day: string; kg: number }) => `${formatWeight(kg, input.weightUnit)} on ${formatDate(day)}`;
  return {
    part: 'weight',
    title: 'Weight',
    facts: [
      { label: 'Latest', value: text(latest) },
      ...(earliest && earliest.day !== latest.day ? [{ label: 'First in this stretch', value: text(earliest) }] : []),
      { label: 'BMI', value: formatBmi(calculateBmi(latest.kg, input.heightCm)) },
    ],
  };
}

/** What was written down, and nothing about what it might mean. */
export function makeDoctorPage(input: DoctorInput): DoctorPage {
  const { today, stretch, parts, diary } = input;
  const from = firstDayOf(today, stretch);
  const stats = input.days.filter(({ day }) => day >= from && day <= today);
  const made: Record<Part, () => Section | null> = {
    cycle: () => diary && cycleSection(diary, from, today),
    activity: () => activitySection(stats),
    food: () => foodSection(stats),
    weight: () => weightSection(input, from),
  };
  return {
    name: input.name,
    about: `${input.age} years, ${formatHeight(input.heightCm, input.heightUnit)}`,
    from,
    to: today,
    sections: PARTS.filter((part) => parts.has(part)).flatMap((part) => made[part]() ?? []),
    questions: input.questions.trim().slice(0, QUESTIONS_MAX),
  };
}
