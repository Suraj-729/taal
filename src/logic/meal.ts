import type { Nutrients } from './food';
import type { Diet } from './types';

const MINUTE = 60_000;

/** Foods logged within this long of each other on one day are one meal. */
export const MEAL_GAP_MS = 60 * MINUTE;
/** A cup of tea isn't a meal. Our own line, not a medical one. */
const MEAL_KCAL = 150;

/**
 * When blood sugar was highest after a meal, for the middle 80 in 100 meals of 36 healthy young
 * adults wearing a sensor (PMC10973852, table 2: 10th percentile 32 minutes, 90th 78).
 */
const PEAK_FROM_MS = 32 * MINUTE;
const PEAK_TO_MS = 78 * MINUTE;
const CLOCK_STEP_MS = 5 * MINUTE;

/** How long a meal stays on screen, and from when it makes sense to ask how it went. */
export const MEAL_SHOWN_MS = 4 * 60 * MINUTE;
export const ASK_AFTER_MS = 30 * MINUTE;
/** A meal can be logged late, but not by more than this. */
export const EATEN_EARLIER_MAX_MIN = 180;
export const EATEN_STEP_MIN = 15;

/** About 4 g of sugar is in the blood of somebody who weighs 70 kg (Wasserman 2009). */
const BLOOD_SUGAR_G = 4;
const BLOOD_SUGAR_AT_KG = 70;

export const FEELINGS = ['awake', 'normal', 'sleepy'] as const;
export type Feeling = (typeof FEELINGS)[number];

export interface MealEntry {
  id: number;
  name: string;
  day: string;
  /** Epoch milliseconds. */
  loggedAt: number;
  nutrients: Pick<Nutrients, 'kcal' | 'carbs' | 'fibre'>;
}

/** What the person said about a meal, kept with one of its foods. */
export interface MealNote {
  foodId: number;
  eatenAt: number;
  feeling: Feeling | null;
}

export interface Meal {
  /** Log entries, in the order they were logged. */
  ids: readonly number[];
  names: readonly string[];
  day: string;
  loggedAt: number;
  lastLoggedAt: number;
  eatenAt: number;
  /** What its carbs turn into once digested. Fibre doesn't, so it is left out. */
  sugarG: number;
  feeling: Feeling | null;
}

export const sugarFrom = ({ carbs, fibre }: Pick<Nutrients, 'carbs' | 'fibre'>) => Math.max(0, carbs - (fibre ?? 0));

/** Turns log entries into meals, both oldest first. Anything too small to be a meal is left out. */
export function groupMeals(entries: readonly MealEntry[], notes: readonly MealNote[]): Meal[] {
  const groups: MealEntry[][] = [];
  for (const entry of entries) {
    const group = groups.at(-1);
    const last = group?.at(-1);
    if (group && last && last.day === entry.day && entry.loggedAt - last.loggedAt <= MEAL_GAP_MS) group.push(entry);
    else groups.push([entry]);
  }
  const noted = new Map(notes.map((note) => [note.foodId, note]));
  return groups.flatMap((group) => {
    const [first] = group;
    const last = group.at(-1);
    if (!first || !last || group.reduce((sum, { nutrients }) => sum + nutrients.kcal, 0) < MEAL_KCAL) return [];
    const note = group.flatMap(({ id }) => noted.get(id) ?? []).at(-1);
    return [
      {
        ids: group.map(({ id }) => id),
        names: group.map(({ name }) => name),
        day: first.day,
        loggedAt: first.loggedAt,
        lastLoggedAt: last.loggedAt,
        eatenAt: note?.eatenAt ?? first.loggedAt,
        sugarG: group.reduce((sum, { nutrients }) => sum + sugarFrom(nutrients), 0),
        feeling: note?.feeling ?? null,
      },
    ];
  });
}

/** The latest meal, while it can still be felt. */
export function mealNow(meals: readonly Meal[], now: number): Meal | null {
  const meal = meals.at(-1);
  // The clock on screen can be half a minute behind a meal logged just now.
  return meal && now - meal.eatenAt < MEAL_SHOWN_MS && now > meal.eatenAt - MINUTE ? meal : null;
}

export const canAsk = ({ eatenAt }: Meal, now: number) => now - eatenAt >= ASK_AFTER_MS;

/** When blood sugar is often highest. Times for a clock, so to the nearest 5 minutes. */
export function peakWindow(eatenAt: number): { from: number; to: number } {
  const tidy = (at: number) => Math.round(at / CLOCK_STEP_MS) * CLOCK_STEP_MS;
  return { from: tidy(eatenAt + PEAK_FROM_MS), to: tidy(eatenAt + PEAK_TO_MS) };
}

/** Sugar in all of the blood at any one moment, in whole grams. */
export const bloodSugarG = (kg: number) => Math.round((BLOOD_SUGAR_G * kg) / BLOOD_SUGAR_AT_KG);

const USUAL_MEALS = 5;

const middle = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[half]! : (sorted[half - 1]! + sorted[half]!) / 2;
};

/** The middle one of the other meals, so one feast doesn't move it. Null until there are enough. */
export function usualSugar(meals: readonly Meal[], except?: Meal): number | null {
  const others = meals.filter((meal) => meal !== except);
  return others.length < USUAL_MEALS ? null : middle(others.map(({ sugarG }) => sugarG));
}

// The person's own pattern

const LIKE_SHARE = 0.25;
const LIKE_G = 10;
const LIKE_MEALS = 4;

export interface Count {
  sleepy: number;
  total: number;
}

type Rated = Meal & { feeling: Feeling };
const ratedOf = (meals: readonly Meal[]) => meals.filter((meal): meal is Rated => meal.feeling !== null);
const count = (meals: readonly Rated[]): Count => ({
  sleepy: meals.filter(({ feeling }) => feeling === 'sleepy').length,
  total: meals.length,
});

/** How meals about this size went before. Null until there are a few. */
export function mealsLike(sugarG: number, meals: readonly Meal[], except?: Meal): Count | null {
  const room = Math.max(LIKE_G, sugarG * LIKE_SHARE);
  const like = ratedOf(meals).filter((meal) => meal !== except && Math.abs(meal.sugarG - sugarG) <= room);
  return like.length < LIKE_MEALS ? null : count(like);
}

const SIDE_MEALS = 5;
/** The usual line for "unlikely to be chance". */
const CHANCE = 0.05;

export type Pattern =
  | { kind: 'learning'; left: number }
  /** Every meal had about the same size, so there is nothing to compare. */
  | { kind: 'same' }
  | { kind: 'none' | 'bigger' | 'smaller'; bigger: Count; smaller: Count };

/**
 * Whether this person gets sleepy more often after their bigger meals than after their smaller ones.
 * Says so only when chance alone would rarely do it.
 */
export function findPattern(meals: readonly Meal[]): Pattern {
  const rated = ratedOf(meals);
  if (rated.length < 2 * SIDE_MEALS) return { kind: 'learning', left: 2 * SIDE_MEALS - rated.length };
  const line = middle(rated.map(({ sugarG }) => sugarG));
  const bigger = count(rated.filter(({ sugarG }) => sugarG > line));
  const smaller = count(rated.filter(({ sugarG }) => sugarG <= line));
  if (bigger.total < SIDE_MEALS) return { kind: 'same' };
  if (fisher(bigger, smaller) >= CHANCE) return { kind: 'none', bigger, smaller };
  const more = bigger.sleepy / bigger.total > smaller.sleepy / smaller.total;
  return { kind: more ? 'bigger' : 'smaller', bigger, smaller };
}

const OFTEN_MEALS = 8;
const OFTEN_SHARE = 0.75;

/** Sleepy after most meals, whatever their size. */
export function oftenSleepy(meals: readonly Meal[]): boolean {
  const { sleepy, total } = count(ratedOf(meals));
  return total >= OFTEN_MEALS && sleepy / total >= OFTEN_SHARE;
}

const logFactorial = (n: number) => {
  let sum = 0;
  for (let i = 2; i <= n; i++) sum += Math.log(i);
  return sum;
};

/** Fisher's exact test, two-sided: right for counts this small. */
export function fisher(a: Count, b: Count): number {
  const total = a.total + b.total;
  const sleepy = a.sleepy + b.sleepy;
  const choose = (n: number, k: number) => logFactorial(n) - logFactorial(k) - logFactorial(n - k);
  const chance = (k: number) =>
    Math.exp(choose(a.total, k) + choose(b.total, sleepy - k) - choose(total, sleepy));
  const seen = chance(a.sleepy);
  let sum = 0;
  for (let k = Math.max(0, sleepy - b.total); k <= Math.min(a.total, sleepy); k++) {
    const p = chance(k);
    if (p <= seen * (1 + 1e-9)) sum += p;
  }
  return Math.min(1, sum);
}

/** Sugar in the meal this food would join: the one being logged right now, or a new one. */
export function sugarWith(
  nutrients: Pick<Nutrients, 'carbs' | 'fibre'>,
  entries: readonly MealEntry[],
  day: string,
  now: number,
): number {
  let sum = sugarFrom(nutrients);
  let before = now;
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i]!;
    if (entry.day !== day || before - entry.loggedAt > MEAL_GAP_MS) break;
    sum += sugarFrom(entry.nutrients);
    before = entry.loggedAt;
  }
  return sum;
}

/** What goes well with a smaller helping. Adds to the plate instead of banning anything. */
export const PAIR_WITH: Record<Diet, string> = {
  veg: 'dal, curd or paneer',
  nonveg: 'fish, eggs or dal',
};

// Asking after lunch

const LUNCH_FROM_HOUR = 11;
const LUNCH_TO_HOUR = 16;
const ASK_LUNCH_AFTER_MS = 60 * MINUTE;

/** When to ask about today's lunch. Null when there was none, or it has an answer. */
export function lunchAskAt(meals: readonly Meal[], day: string): number | null {
  const lunch = meals
    .filter((meal) => {
      const hour = new Date(meal.eatenAt).getHours();
      return meal.day === day && hour >= LUNCH_FROM_HOUR && hour < LUNCH_TO_HOUR;
    })
    .at(-1);
  return !lunch || lunch.feeling !== null ? null : lunch.eatenAt + ASK_LUNCH_AFTER_MS;
}
