import {
  addCountedSteps,
  addWater,
  getCounterReading,
  getDays,
  getLastStepsDay,
  markCelebrated,
  removeLastWater,
  saveDayGoals,
  saveStepTotals,
  wasCelebrated,
} from '../dayQueries';
import { migrate, SCHEMA_VERSION } from '../migrations';
import { getProfile, getSettings, getWeights } from '../queries';
import type { Db } from '../types';
import { createTestDb } from './testDb';

let db: Db;
beforeEach(async () => {
  db = createTestDb();
  await migrate(db);
});

const day = '2026-12-31';

it('upgrades a Phase 1 database without losing anything', async () => {
  const old = createTestDb();
  await migrate(old, 1);
  await old.execAsync(`
    INSERT INTO profile VALUES (1, 'Test', 30, '2026-12-31', 'male', 180, 'light', 'lose', 'veg');
    INSERT INTO weight_log VALUES ('2026-12-31', 80.5, 1);
    UPDATE settings SET weight_unit = 'lb', loss_pace = 0.25;`);
  await migrate(old);

  const row = await old.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  expect(row?.user_version).toBe(SCHEMA_VERSION);
  expect((await getProfile(old))?.name).toBe('Test');
  expect(await getWeights(old)).toEqual([{ day, kg: 80.5 }]);
  expect(await getSettings(old)).toMatchObject({
    weightUnit: 'lb',
    lossPace: 0.25,
    stepGoal: 7000,
    waterGoalMl: 2000,
  });
});

it('replaces Health Connect totals instead of adding them', async () => {
  await saveStepTotals(db, [{ day, steps: 1200 }], 1);
  await saveStepTotals(db, [{ day, steps: 1500 }], 2);
  expect((await getDays(db))[0]?.steps).toBe(1500);
  expect(await getLastStepsDay(db, 'healthConnect')).toBe(day);
  expect(await getLastStepsDay(db, 'sensor')).toBeNull();
});

it('adds sensor steps and remembers the reading', async () => {
  const reading = { total: 5000, bootedAt: 10, readAt: 20 };
  await addCountedSteps(db, new Map([[day, 300]]), reading);
  await addCountedSteps(db, new Map([[day, 200]]), { ...reading, total: 5200, readAt: 30 });
  expect((await getDays(db))[0]?.steps).toBe(500);
  expect(await getCounterReading(db)).toEqual({ total: 5200, bootedAt: 10, readAt: 30 });
});

it('logs water and undoes only the last glass of that day', async () => {
  await addWater(db, '2026-12-30', 250, 1);
  await addWater(db, day, 250, 2);
  await addWater(db, day, 250, 3);
  await removeLastWater(db, day);
  await removeLastWater(db, '2026-12-29');
  expect((await getDays(db)).map((d) => [d.day, d.waterMl])).toEqual([
    [day, 250],
    ['2026-12-30', 250],
  ]);
});

it('keeps the goals each day had, and its celebration', async () => {
  await saveDayGoals(db, day, { stepGoal: 5000, waterGoalMl: 2000 });
  await markCelebrated(db, day);
  await saveDayGoals(db, day, { stepGoal: 6000, waterGoalMl: 2000 });
  await addWater(db, day, 250, 1);
  expect(await wasCelebrated(db, day)).toBe(true);
  expect(await wasCelebrated(db, '2026-12-30')).toBe(false);
  expect((await getDays(db))[0]).toMatchObject({ stepGoal: 6000, waterGoalMl: 2000 });
});
