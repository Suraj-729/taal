import { FOODS } from '@/data/foods';
import { defaultPortion, portionNutrients } from '@/logic/food';
import { groupMeals } from '@/logic/meal';

import { addFood, removeFood } from '../foodQueries';
import { getMealEntries, getMealNotes, saveMealNote } from '../mealQueries';
import { migrate } from '../migrations';
import type { Db } from '../types';
import { createTestDb } from './testDb';

const day = '2027-01-01';
const at = (hour: number, minute = 0) => new Date(2027, 0, 1, hour, minute).getTime();
let db: Db;

const log = (key: string, when: number, on = day) => {
  const food = FOODS.find((each) => each.key === key)!;
  const portion = defaultPortion(food);
  return addFood(db, on, { food, portion, nutrients: portionNutrients(food.per100, portion) }, when);
};
const meals = async (from = day) => groupMeals(await getMealEntries(db, from), await getMealNotes(db, from));

beforeEach(async () => {
  db = createTestDb();
  await migrate(db);
});

it('keeps one note for a meal, whichever food it was given to', async () => {
  const rice = await log('rice', at(13));
  await saveMealNote(db, [rice], { eatenAt: at(12, 45), feeling: null });
  const dal = await log('dal', at(13, 5));
  expect(await meals()).toMatchObject([{ ids: [rice, dal], eatenAt: at(12, 45), feeling: null }]);
  await saveMealNote(db, [rice, dal], { eatenAt: at(12, 45), feeling: 'sleepy' });
  expect(await getMealNotes(db, day)).toEqual([{ foodId: rice, eatenAt: at(12, 45), feeling: 'sleepy' }]);
});

it('keeps the answer when one of the foods is removed, and drops it with the last one', async () => {
  const rice = await log('rice', at(13));
  const fish = await log('fish', at(13, 2));
  const dinner = await log('roti', at(20));
  await saveMealNote(db, [rice, fish], { eatenAt: at(13), feeling: 'sleepy' });
  await removeFood(db, rice);
  expect(await getMealNotes(db, day)).toEqual([{ foodId: fish, eatenAt: at(13), feeling: 'sleepy' }]);
  await removeFood(db, fish);
  expect(await db.getAllAsync('SELECT * FROM meal_notes')).toEqual([]);
  expect((await getMealEntries(db, day)).map(({ id }) => id)).toEqual([dinner]);
});

it('never takes an answer from another meal when a food goes', async () => {
  const rice = await log('rice', at(13));
  const late = await log('dal', at(13, 40));
  await saveMealNote(db, [rice], { eatenAt: at(13), feeling: 'sleepy' });
  await saveMealNote(db, [late], { eatenAt: at(13, 40), feeling: 'awake' });
  await removeFood(db, rice);
  expect(await getMealNotes(db, day)).toEqual([{ foodId: late, eatenAt: at(13, 40), feeling: 'awake' }]);
});

it('reads only as far back as it is asked to', async () => {
  await saveMealNote(db, [await log('rice', at(-11), '2026-12-31')], { eatenAt: at(-11), feeling: 'normal' });
  await log('rice', at(13));
  expect(await meals()).toHaveLength(1);
  expect(await meals('2026-12-31')).toHaveLength(2);
});

it('refuses an answer the app does not know', async () => {
  const rice = await log('rice', at(13));
  await expect(saveMealNote(db, [rice], { eatenAt: at(13), feeling: 'dizzy' as 'awake' })).rejects.toThrow(/CHECK/);
});
