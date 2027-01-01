import { createTestDb } from '@/db/__tests__/testDb';
import { migrate } from '@/db/migrations';
import type { Db } from '@/db/types';
import { defaultPortion, type Food } from '@/logic/food';

import { findFood, useFood } from '../food';
import { useMeals } from '../meals';

let mockDb: Db;
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));

const food = (key: string) => findFood(key, []) as Food;
const add = (key: string) => useFood.getState().add(food(key), defaultPortion(food(key)));
const settled = () => useMeals.getState().refresh();

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2027, 0, 1, 13, 0) });
  mockDb = createTestDb();
  await migrate(mockDb);
  useFood.getState().reset();
  await useFood.getState().refresh();
});
afterEach(() => jest.useRealTimers());

it('follows logged food and keeps what was said about a meal', async () => {
  const rice = await add('rice');
  await settled();
  const [lunch] = useMeals.getState().meals;
  expect(lunch?.ids).toEqual([rice]);
  await useMeals.getState().note(lunch!, { eatenAt: lunch!.eatenAt - 900_000 });
  await useMeals.getState().note(useMeals.getState().meals[0]!, { feeling: 'sleepy' });
  expect(useMeals.getState().meals[0]).toMatchObject({ eatenAt: lunch!.eatenAt - 900_000, feeling: 'sleepy' });

  const dal = await add('dal');
  await settled();
  expect(useMeals.getState().meals[0]).toMatchObject({ ids: [rice, dal], feeling: 'sleepy' });
});

it('forgets everything when the food is gone', async () => {
  await add('rice');
  await settled();
  expect(useMeals.getState().meals).toHaveLength(1);
  useFood.getState().reset();
  expect(useMeals.getState()).toMatchObject({ loaded: false, meals: [], entries: [] });
});
