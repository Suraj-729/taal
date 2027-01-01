import type { Diet } from './types';

export interface Nutrients {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  /** Null when a packet doesn't list it. */
  fibre: number | null;
}

/** kcal, protein, carbs, fat, fibre, in the order the food list is written. */
export type Per100 = readonly [number, number, number, number, number];

export interface Serving {
  name: string;
  g: number;
  /** How many the stepper starts at. One when left out. */
  start?: number;
}

export type FoodSource =
  | { from: 'usda'; id: number; name: string }
  | { from: 'cofid'; name: string }
  | { from: 'recipe'; parts: readonly { name: string; g: number }[] }
  | { from: 'you' }
  /** Guessed from a photo. Never part of the food list. */
  | { from: 'ai' };

export interface Food {
  key: string;
  name: string;
  /** Other names people search for. */
  also: string;
  veg: boolean;
  per100: Nutrients;
  servings: readonly Serving[];
  source: FoodSource;
}

export interface Ingredient {
  id: number;
  name: string;
  usdaName: string;
  per100: Per100;
}

/** An amount of one food, as picked on screen. */
export interface Portion {
  serving: Serving;
  quantity: number;
}

type Sourced = Pick<Food, 'per100' | 'source'>;

export const WATER: Ingredient = { id: 0, name: 'water', usdaName: '', per100: [0, 0, 0, 0, 0] };

const nutrients = ([kcal, protein, carbs, fat, fibre]: Per100): Nutrients => ({
  kcal,
  protein,
  carbs,
  fat,
  fibre,
});

export const usda = (id: number, name: string, per100: Per100): Sourced => ({
  per100: nutrients(per100),
  source: { from: 'usda', id, name },
});

export const cofid = (name: string, per100: Per100): Sourced => ({
  per100: nutrients(per100),
  source: { from: 'cofid', name },
});

/** A dish worked out from what goes into 100 g of it, once cooked. */
export function recipe(...parts: readonly (readonly [Ingredient, number])[]): Sourced {
  const total = [0, 1, 2, 3, 4].map((at) =>
    parts.reduce((sum, [ingredient, g]) => sum + ((ingredient.per100[at] ?? 0) * g) / 100, 0),
  );
  const [kcal = 0, protein = 0, carbs = 0, fat = 0, fibre = 0] = total;
  return {
    per100: { kcal, protein, carbs, fat, fibre },
    source: { from: 'recipe', parts: parts.map(([{ name }, g]) => ({ name, g })) },
  };
}

export const portionGrams = ({ serving, quantity }: Portion) => serving.g * quantity;

export function portionNutrients(per100: Nutrients, portion: Portion): Nutrients {
  const share = portionGrams(portion) / 100;
  return {
    kcal: per100.kcal * share,
    protein: per100.protein * share,
    carbs: per100.carbs * share,
    fat: per100.fat * share,
    fibre: per100.fibre === null ? null : per100.fibre * share,
  };
}

/** Rebuilds a food from something eaten, for when it isn't in any list. */
export function foodFromPortion(
  key: string,
  name: string,
  portion: Portion,
  eaten: Nutrients,
  source: FoodSource,
): Food {
  const to100: Portion = { serving: { name: 'g', g: 10_000 / portionGrams(portion) }, quantity: 1 };
  return {
    key,
    name,
    also: '',
    veg: true,
    per100: portionNutrients(eaten, to100),
    servings: isGrams(portion.serving) ? [] : [portion.serving],
    source,
  };
}

export type DayNutrients = Nutrients & { fibre: number };

/** Fibre a packet didn't list adds nothing, so the day's fibre is never overstated. */
export function addUp(items: readonly Nutrients[]): DayNutrients {
  const sum = (pick: (n: Nutrients) => number) => items.reduce((all, n) => all + pick(n), 0);
  return {
    kcal: sum((n) => n.kcal),
    protein: sum((n) => n.protein),
    carbs: sum((n) => n.carbs),
    fat: sum((n) => n.fat),
    fibre: sum((n) => n.fibre ?? 0),
  };
}

// Portions

/** Weighing instead of counting. It is always the last choice for a food. */
export const GRAMS: Serving = { name: 'g', g: 1, start: 100 };
export const isGrams = (serving: Serving) => serving.name === GRAMS.name;

export const QUANTITY_MAX = 50;
export const GRAMS_MAX = 2000;

export function defaultPortion(food: Food): Portion {
  const serving = food.servings[0] ?? GRAMS;
  return { serving, quantity: serving.start ?? 1 };
}

/** An amount from an earlier day, using the serving's weight as it is now. */
export function refit(food: Food, portion: Portion): Portion {
  const now = food.servings.find(({ name }) => name === portion.serving.name);
  return now ? { ...portion, serving: now } : portion;
}

/** Halves for a katori or a roti, whole numbers for almonds, tens for grams. */
function stepOf({ serving, quantity }: Portion): number {
  if (isGrams(serving)) return 10;
  return (serving.start ?? 1) >= 5 || quantity >= 10 ? 1 : 0.5;
}

/** The next or previous stop. It never goes below one step or above the most allowed. */
export function nudge(portion: Portion, direction: 1 | -1): Portion {
  const step = stepOf(portion);
  const at = portion.quantity / step;
  const next = direction === 1 ? Math.floor(at + 1e-9) + 1 : Math.ceil(at - 1e-9) - 1;
  const max = isGrams(portion.serving) ? GRAMS_MAX : QUANTITY_MAX;
  return { ...portion, quantity: Math.min(max, Math.max(step, next * step)) };
}

/** Switching the unit keeps the weight the same, to the nearest stop. */
export function switchServing(portion: Portion, serving: Serving): Portion {
  const grams = portionGrams(portion);
  if (isGrams(serving)) return { serving, quantity: Math.min(GRAMS_MAX, Math.max(1, Math.round(grams))) };
  const step = stepOf({ serving, quantity: 0 });
  const quantity = Math.max(step, Math.round(grams / serving.g / step) * step);
  return { serving, quantity: Math.min(QUANTITY_MAX, quantity) };
}

const SAME_FOR_MANY = new Set(
  'roti katori idli dosa vada paratha puri papad naan samosa pakora ladoo litchi chikoo sitaphal tbsp tsp g'.split(' '),
);

/** 2 roti, 2 slices, 2 mangoes. Indian foods keep one form, the way people say them. */
export function plural(name: string, quantity: number): string {
  const last = name.split(' ').at(-1) ?? name;
  if (quantity <= 1 || SAME_FOR_MANY.has(last)) return name;
  if (last === 'half') return name.replace(/half$/, 'halves');
  return /(s|sh|ch|[^aeiou]o)$/.test(name) ? `${name}es` : `${name}s`;
}

/** Up to one decimal, and none when it isn't needed. */
export const formatAmount = (value: number) => String(Math.round(value * 10) / 10);

/** "2 roti, 80 g", or just "80 g" when it was weighed. */
export function portionText(portion: Portion): string {
  const grams = `${formatAmount(portionGrams(portion))} g`;
  if (isGrams(portion.serving)) return grams;
  return `${formatAmount(portion.quantity)} ${plural(portion.serving.name, portion.quantity)}, ${grams}`;
}

// Search

const simplify = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9% ]+/g, ' ');

/** How well one typed word fits a food. Lower is better, null is no match. */
function wordScore(word: string, name: string, also: string): number | null {
  if (name.startsWith(word)) return 0;
  if (name.includes(` ${word}`)) return 1;
  if (` ${also}`.includes(` ${word}`)) return 2;
  return word.length >= 3 && `${name} ${also}`.includes(word) ? 4 : null;
}

/** Every typed word has to match. Ties keep the order of the list, veg first for people who eat veg. */
export function searchFoods(foods: readonly Food[], query: string, diet: Diet): Food[] {
  const words = simplify(query).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  return foods
    .flatMap((food) => {
      const name = simplify(food.name);
      const also = simplify(food.also);
      let score = diet === 'veg' && !food.veg ? 0.5 : 0;
      for (const word of words) {
        const fit = wordScore(word, name, also);
        if (fit === null) return [];
        score += fit;
      }
      return [{ food, score }];
    })
    .sort((a, b) => a.score - b.score)
    .map(({ food }) => food);
}

/** The whole list for browsing. Veg people see veg foods first, and nothing is hidden. */
export function browseOrder(foods: readonly Food[], diet: Diet): Food[] {
  if (diet === 'nonveg') return [...foods];
  return [...foods.filter((food) => food.veg), ...foods.filter((food) => !food.veg)];
}

// Your own foods

/** What a number field holds. Null when it isn't a number. */
export function readNumber(text: string): number | null {
  const tidy = text.trim().replace(',', '.');
  return /^\d+(\.\d+)?$|^\.\d+$/.test(tidy) ? Number(tidy) : null;
}

export type Basis = '100g' | 'serving';

export interface FoodForm {
  name: string;
  /** What the numbers are for, copied from the packet. */
  basis: Basis;
  servingG: string;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
  fibre: string;
}

export const FOOD_NAME_MAX = 40;
/** Pure fat, the most energy any food can hold. */
const KCAL_MAX = 902;
const HEAVIEST = 102;

export type FormProblem = 'name' | 'serving' | 'numbers' | 'too-heavy' | 'too-much-energy';

export type FormResult =
  | { ok: true; name: string; servingG: number; per100: Nutrients }
  | { ok: false; problem: FormProblem };

/** Whether 100 g of anything can hold this much. Labels round each number, so a little over is fine. */
export const isPossible = ({ kcal, protein, carbs, fat, fibre }: Nutrients) =>
  Math.max(protein + carbs + fat, fibre ?? 0) <= HEAVIEST && kcal <= KCAL_MAX;

/** Turns a filled-in form into a food, or says what is missing or can't be right. */
export function readFoodForm(form: FoodForm): FormResult {
  const name = form.name.trim();
  if (name === '') return { ok: false, problem: 'name' };
  const servingG = readNumber(form.servingG);
  if (servingG === null || servingG < 1 || servingG > GRAMS_MAX) return { ok: false, problem: 'serving' };
  const [kcal, protein, carbs, fat] = [form.kcal, form.protein, form.carbs, form.fat].map(readNumber);
  const fibre = form.fibre.trim() === '' ? null : readNumber(form.fibre);
  if (kcal == null || protein == null || carbs == null || fat == null) return { ok: false, problem: 'numbers' };
  if (fibre === null && form.fibre.trim() !== '') return { ok: false, problem: 'numbers' };

  const to100 = form.basis === '100g' ? 1 : 100 / servingG;
  const per100: Nutrients = {
    kcal: kcal * to100,
    protein: protein * to100,
    carbs: carbs * to100,
    fat: fat * to100,
    fibre: fibre === null ? null : fibre * to100,
  };
  if (!isPossible({ ...per100, kcal: 0 })) return { ok: false, problem: 'too-heavy' };
  if (!isPossible(per100)) return { ok: false, problem: 'too-much-energy' };
  return { ok: true, name, servingG, per100 };
}

/** The form for changing a food that was added before. */
export function formFrom(food: Food): FoodForm {
  const { kcal, protein, carbs, fat, fibre } = food.per100;
  const text = (value: number) => String(Math.round(value * 100) / 100);
  return {
    name: food.name,
    basis: '100g',
    servingG: text(food.servings[0]?.g ?? 100),
    kcal: text(kcal),
    protein: text(protein),
    carbs: text(carbs),
    fat: text(fat),
    fibre: fibre === null ? '' : text(fibre),
  };
}
