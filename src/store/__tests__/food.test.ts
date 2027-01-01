import { createTestDb } from '@/db/__tests__/testDb';
import { migrate } from '@/db/migrations';
import type { Db } from '@/db/types';
import { addUp, defaultPortion, refit, type Food } from '@/logic/food';

import { findFood, useFood } from '../food';

let mockDb: Db;
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));

const food = (key: string) => findFood(key, useFood.getState().mine) as Food;
const kcal = () => Math.round(addUp(useFood.getState().entries.map((e) => e.nutrients)).kcal);

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 31, 21, 0) });
  mockDb = createTestDb();
  await migrate(mockDb);
  useFood.getState().reset();
  await useFood.getState().refresh();
});
afterEach(() => jest.useRealTimers());

it('logs a recent food again with the amount from last time', async () => {
  const roti = food('roti');
  await useFood.getState().add(roti, { ...defaultPortion(roti), quantity: 3 });
  const [recent] = useFood.getState().recents;
  if (!recent) throw new Error('Nothing recent');
  await useFood.getState().add(food(recent.food), refit(roti, recent.portion));
  expect(useFood.getState().entries.map((e) => e.portion.quantity)).toEqual([3, 3]);
  expect(kcal()).toBe(571); // 6 roti of 40 g at 238 kcal per 100 g
});

it('holds new food in the air until it lands, and drops it on undo', async () => {
  const egg = food('egg');
  const first = await useFood.getState().add(egg, defaultPortion(egg));
  const second = await useFood.getState().add(egg, defaultPortion(egg), { x: 1, y: 2, width: 3, height: 4 });
  expect(useFood.getState().arrivals.map(({ id }) => id)).toEqual([first, second]);
  await useFood.getState().remove(second);
  expect(useFood.getState().arrivals.map(({ id }) => id)).toEqual([first]);
  expect(useFood.getState().entries).toHaveLength(1);
  useFood.getState().land([first]);
  expect(useFood.getState().arrivals).toEqual([]);
  expect(useFood.getState().entries).toHaveLength(1);
});

it('starts a clean day after midnight and keeps the recents', async () => {
  const dal = food('dal');
  await useFood.getState().add(dal, defaultPortion(dal));
  jest.setSystemTime(new Date(2027, 0, 1, 0, 5));
  await useFood.getState().refresh();
  expect(useFood.getState()).toMatchObject({ day: '2027-01-01', entries: [] });
  expect(useFood.getState().recents).toHaveLength(1);
});

it('says so when food cannot be read, and recovers', async () => {
  const good = mockDb;
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockDb = createTestDb(); // no tables
  await useFood.getState().refresh();
  expect(useFood.getState().status).toBe('error');
  mockDb = good;
  await useFood.getState().refresh();
  expect(useFood.getState().status).toBe('ready');
  quiet.mockRestore();
});

it('adds, changes and deletes your own food', async () => {
  const per100 = { kcal: 400, protein: 33, carbs: 40, fat: 12, fibre: null };
  const key = await useFood.getState().saveMine({ name: 'Bar', servingG: 60, per100 });
  await useFood.getState().add(food(key), defaultPortion(food(key)));
  await useFood.getState().saveMine({ name: 'Bar', servingG: 50, per100 }, key);
  expect(food(key).servings).toEqual([{ name: 'serving', g: 50 }]);
  await useFood.getState().deleteMine(key);
  expect(food(key)).toBeUndefined();
  expect(kcal()).toBe(240); // the day it was eaten on keeps its numbers
});

it('logs a whole plate at once, or nothing of it', async () => {
  const [roti, dal] = [food('roti'), food('dal')];
  const plate = [roti, dal].map((item) => ({ food: item, portion: defaultPortion(item) }));
  await useFood.getState().addAll(plate);
  expect(useFood.getState().entries.map(({ name }) => name)).toEqual([dal.name, roti.name]);
  expect(useFood.getState().arrivals.map((arrival) => arrival.food)).toEqual(['roti', 'dal']);

  const broken = { ...dal, per100: { ...dal.per100, kcal: -1 } };
  await expect(
    useFood.getState().addAll([...plate, { food: broken, portion: defaultPortion(dal) }]),
  ).rejects.toThrow();
  await useFood.getState().refresh();
  expect(useFood.getState().entries).toHaveLength(2);
  expect(useFood.getState().arrivals).toHaveLength(2);
});
