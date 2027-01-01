import { FOODS } from '@/data/foods';
import { portionNutrients, type Food, type Portion } from '@/logic/food';

import {
  addFood,
  changeFood,
  deleteMyFood,
  getDayFood,
  getFavourites,
  getMyFoods,
  getRecentFoods,
  removeFood,
  saveMyFood,
  setFavourite,
} from '../foodQueries';
import { migrate, SCHEMA_VERSION } from '../migrations';
import { getRun } from '../runQueries';
import type { Db } from '../types';
import { createTestDb } from './testDb';

let db: Db;
beforeEach(async () => {
  db = createTestDb();
  await migrate(db);
});

const day = '2026-12-31';
const food = (key: string) => FOODS.find((f) => f.key === key) as Food;
const log = (f: Food, quantity: number, on = day, serving = f.servings[0]) => {
  const portion = { serving, quantity } as Portion;
  return addFood(db, on, { food: f, portion, nutrients: portionNutrients(f.per100, portion) }, 1);
};
const bar = {
  name: 'Protein bar',
  servingG: 60,
  per100: { kcal: 400, protein: 33, carbs: 40, fat: 12, fibre: null },
};

it('upgrades a Phase 3 database without losing a run', async () => {
  const old = createTestDb();
  await migrate(old, 3);
  await old.execAsync(
    `INSERT INTO runs (day, started_at, ended_at, distance_m) VALUES ('${day}', 1, 2, 5030)`,
  );
  await migrate(old);
  const row = await old.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  expect(row?.user_version).toBe(SCHEMA_VERSION);
  expect((await getRun(old, 1))?.distanceM).toBe(5030);
  expect(await getDayFood(old, day)).toEqual([]);
});

it('logs food for one day only, newest first', async () => {
  await log(food('roti'), 2, '2026-12-30');
  await log(food('roti'), 2);
  await log(food('dal'), 1);
  const today = await getDayFood(db, day);
  expect(today.map((entry) => entry.name)).toEqual(['Dal, home style', 'Roti']);
  expect(today[1]).toMatchObject({
    food: 'roti',
    portion: { serving: { name: 'roti', g: 40 }, quantity: 2 },
    nutrients: { kcal: expect.closeTo(190.4, 6) },
  });
});

it('changes and removes one entry', async () => {
  const roti = food('roti');
  const id = await log(roti, 2);
  await log(roti, 1);
  const portion: Portion = { serving: { name: 'roti', g: 40 }, quantity: 3 };
  await changeFood(db, id, { food: roti, portion, nutrients: portionNutrients(roti.per100, portion) });
  expect((await getDayFood(db, day)).map((e) => Math.round(e.nutrients.kcal))).toEqual([95, 286]);
  await removeFood(db, id);
  expect(await getDayFood(db, day)).toHaveLength(1);
});

it('remembers each recent food once, with the last amount', async () => {
  await log(food('roti'), 2, '2026-12-29');
  await log(food('egg'), 3, '2026-12-30');
  await log(food('roti'), 4);
  expect(await getRecentFoods(db, 10)).toEqual([
    { food: 'roti', portion: { serving: { name: 'roti', g: 40 }, quantity: 4 } },
    { food: 'egg', portion: { serving: { name: 'egg', g: 50 }, quantity: 3 } },
  ]);
  expect(await getRecentFoods(db, 1)).toHaveLength(1);
});

it('keeps where the numbers came from with every entry', async () => {
  for (const key of ['rice', 'paneer', 'roti']) await log(food(key), 1);
  const rows = await db.getAllAsync<{ source: string }>('SELECT source FROM food_log ORDER BY id');
  expect(rows.map((row) => row.source)).toEqual([
    'USDA FoodData Central 169757',
    'UK CoFID 2021: Cheese, paneer',
    'Recipe: 70 g whole wheat flour, 30 g water',
  ]);
});

it('turns favourites on and off, latest first', async () => {
  await setFavourite(db, 'roti', true, 1);
  await setFavourite(db, 'egg', true, 2);
  await setFavourite(db, 'roti', true, 3); // already one: keeps its place
  expect(await getFavourites(db)).toEqual(['egg', 'roti']);
  await setFavourite(db, 'egg', false, 4);
  expect(await getFavourites(db)).toEqual(['roti']);
});

it('leaves past days alone when your own food changes or goes', async () => {
  const key = await saveMyFood(db, bar);
  const [mine] = await getMyFoods(db);
  expect(mine).toMatchObject({ key, name: 'Protein bar', per100: { kcal: 400, fibre: null } });
  await log(mine as Food, 1);
  await setFavourite(db, key, true, 1);

  await saveMyFood(db, { ...bar, name: 'Bar', per100: { ...bar.per100, kcal: 100 } }, key);
  expect((await getMyFoods(db)).map((f) => f.name)).toEqual(['Bar']);
  await deleteMyFood(db, key);
  expect(await getMyFoods(db)).toEqual([]);
  expect(await getFavourites(db)).toEqual([]);
  expect((await getDayFood(db, day))[0]).toMatchObject({
    name: 'Protein bar',
    nutrients: { kcal: 240, fibre: null },
  });

  // A new food must not inherit the old one's history.
  expect(await saveMyFood(db, { ...bar, name: 'Other' })).not.toBe(key);
});

it('logs a guess from a photo with its source, but never offers it as a food to pick again', async () => {
  const guess: Food = {
    key: 'ai:litti-chokha', name: 'Litti chokha', also: '', veg: true, per100: bar.per100, servings: [], source: { from: 'ai' },
  };
  await log(food('roti'), 2);
  await log(guess, 200, day, { name: 'g', g: 1 });
  expect((await getDayFood(db, day)).map(({ name }) => name)).toEqual(['Litti chokha', 'Roti']);
  expect((await getRecentFoods(db, 9)).map((recent) => recent.food)).toEqual(['roti']);
  const row = await db.getFirstAsync<{ source: string }>("SELECT source FROM food_log WHERE food LIKE 'ai:%'");
  expect(row?.source).toBe('Guessed by an AI from a photo');
});
