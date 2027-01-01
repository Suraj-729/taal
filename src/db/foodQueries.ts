import type { Food, Nutrients, Portion } from '@/logic/food';
import { MEAL_GAP_MS } from '@/logic/meal';
import { GUESSED } from '@/logic/photoFood';

import type { Db, LoggedFood, RecentFood } from './types';

const MINE = 'my:';
export const isMine = (key: string) => key.startsWith(MINE);
const idOf = (key: string) => Number(key.slice(MINE.length));

/** Where an entry's numbers came from, kept next to them. */
function sourceText({ source }: Food): string {
  switch (source.from) {
    case 'usda':
      return `USDA FoodData Central ${source.id}`;
    case 'cofid':
      return `UK CoFID 2021: ${source.name}`;
    case 'recipe':
      return `Recipe: ${source.parts.map(({ g, name }) => `${g} g ${name}`).join(', ')}`;
    case 'you':
      return 'Added by you';
    case 'ai':
      return 'Guessed by an AI from a photo';
  }
}

export interface NewEntry {
  food: Food;
  portion: Portion;
  nutrients: Nutrients;
}

const amounts = ({ portion, nutrients: n }: NewEntry) => [
  portion.serving.name,
  portion.serving.g,
  portion.quantity,
  n.kcal,
  n.protein,
  n.carbs,
  n.fat,
  n.fibre,
];

export async function addFood(db: Db, day: string, entry: NewEntry, now: number): Promise<number> {
  const { food } = entry;
  const result = await db.runAsync(
    `INSERT INTO food_log (day, food, name, source, serving, serving_g, quantity,
                           kcal, protein_g, carbs_g, fat_g, fibre_g, logged_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [day, food.key, food.name, sourceText(food), ...amounts(entry), now],
  );
  return result.lastInsertRowId;
}

export async function changeFood(db: Db, id: number, entry: NewEntry): Promise<void> {
  await db.runAsync(
    `UPDATE food_log SET serving = ?, serving_g = ?, quantity = ?,
       kcal = ?, protein_g = ?, carbs_g = ?, fat_g = ?, fibre_g = ?, source = ?
     WHERE id = ?`,
    [...amounts(entry), sourceText(entry.food), id],
  );
}

export async function removeFood(db: Db, id: number): Promise<void> {
  await db.withTransactionAsync(async () => {
    // What was said about the meal stays with the rest of it.
    await db.runAsync(
      `UPDATE OR IGNORE meal_notes SET food_id = (
         SELECT other.id FROM food_log AS gone JOIN food_log AS other
           ON other.day = gone.day AND other.id <> gone.id AND ABS(other.logged_at - gone.logged_at) <= ?
         WHERE gone.id = ? ORDER BY ABS(other.logged_at - gone.logged_at), other.id LIMIT 1)
       WHERE food_id = ? AND EXISTS (
         SELECT 1 FROM food_log AS gone JOIN food_log AS other
           ON other.day = gone.day AND other.id <> gone.id AND ABS(other.logged_at - gone.logged_at) <= ?
         WHERE gone.id = ?)`,
      [MEAL_GAP_MS, id, id, MEAL_GAP_MS, id],
    );
    await db.runAsync('DELETE FROM meal_notes WHERE food_id = ?', [id]);
    await db.runAsync('DELETE FROM food_log WHERE id = ?', [id]);
  });
}

interface PortionRow {
  food: string;
  serving: string;
  servingG: number;
  quantity: number;
}

const portionFrom = (row: PortionRow): Portion => ({
  serving: { name: row.serving, g: row.servingG },
  quantity: row.quantity,
});

/** Newest first. */
export async function getDayFood(db: Db, day: string): Promise<LoggedFood[]> {
  const rows = await db.getAllAsync<PortionRow & Nutrients & { id: number; name: string }>(
    `SELECT id, food, name, serving, serving_g AS servingG, quantity,
            kcal, protein_g AS protein, carbs_g AS carbs, fat_g AS fat, fibre_g AS fibre
     FROM food_log WHERE day = ? ORDER BY id DESC`,
    [day],
  );
  return rows.map((row) => {
    const { id, food, name, kcal, protein, carbs, fat, fibre } = row;
    return { id, food, name, portion: portionFrom(row), nutrients: { kcal, protein, carbs, fat, fibre } };
  });
}

/** Each food once, latest first, with the amount it was last logged in. Photo guesses aren't foods to pick again. */
export async function getRecentFoods(db: Db, limit: number): Promise<RecentFood[]> {
  const rows = await db.getAllAsync<PortionRow>(
    `SELECT food, serving, serving_g AS servingG, quantity FROM food_log
     WHERE id IN (SELECT MAX(id) FROM food_log GROUP BY food) AND food NOT LIKE ?
     ORDER BY id DESC LIMIT ?`,
    [`${GUESSED}%`, limit],
  );
  return rows.map((row) => ({ food: row.food, portion: portionFrom(row) }));
}

export async function getFavourites(db: Db): Promise<string[]> {
  const rows = await db.getAllAsync<{ food: string }>(
    'SELECT food FROM favourite_foods ORDER BY added_at DESC',
  );
  return rows.map(({ food }) => food);
}

export async function setFavourite(db: Db, key: string, on: boolean, now: number): Promise<void> {
  if (on) {
    await db.runAsync('INSERT OR IGNORE INTO favourite_foods (food, added_at) VALUES (?, ?)', [key, now]);
  } else {
    await db.runAsync('DELETE FROM favourite_foods WHERE food = ?', [key]);
  }
}

/** Newest first. */
export async function getMyFoods(db: Db): Promise<Food[]> {
  const rows = await db.getAllAsync<Nutrients & { id: number; name: string; servingG: number }>(
    `SELECT id, name, serving_g AS servingG, kcal, protein_g AS protein, carbs_g AS carbs,
            fat_g AS fat, fibre_g AS fibre
     FROM my_foods ORDER BY id DESC`,
  );
  return rows.map(({ id, name, servingG, ...per100 }) => ({
    key: `${MINE}${id}`,
    name,
    also: '',
    veg: true, // never sorted below other foods: it is theirs
    per100,
    servings: [{ name: 'serving', g: servingG }],
    source: { from: 'you' },
  }));
}

export interface MyFood {
  name: string;
  servingG: number;
  per100: Nutrients;
}

const values = ({ name, servingG, per100: n }: MyFood) => [
  name,
  servingG,
  n.kcal,
  n.protein,
  n.carbs,
  n.fat,
  n.fibre,
];

/** Saves a new food, or a change to the one with this key. Returns its key. */
export async function saveMyFood(db: Db, food: MyFood, key?: string): Promise<string> {
  if (key !== undefined) {
    await db.runAsync(
      `UPDATE my_foods SET name = ?, serving_g = ?, kcal = ?, protein_g = ?, carbs_g = ?,
         fat_g = ?, fibre_g = ? WHERE id = ?`,
      [...values(food), idOf(key)],
    );
    return key;
  }
  const result = await db.runAsync(
    `INSERT INTO my_foods (name, serving_g, kcal, protein_g, carbs_g, fat_g, fibre_g)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    values(food),
  );
  return `${MINE}${result.lastInsertRowId}`;
}

/** Days it was eaten on keep their own copy, so they don't change. */
export async function deleteMyFood(db: Db, key: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM favourite_foods WHERE food = ?', [key]);
    await db.runAsync('DELETE FROM my_foods WHERE id = ?', [idOf(key)]);
  });
}
