import type { RunPoint } from '@/logic/run';

import { migrate, SCHEMA_VERSION } from '../migrations';
import { getSettings, saveSettings } from '../queries';
import {
  createRun,
  deleteRun,
  finishRun,
  getDayRuns,
  getOpenRun,
  getPoints,
  getRun,
  getRuns,
  savePoint,
  saveStepsAtStart,
  type RunTotals,
} from '../runQueries';
import type { Db } from '../types';
import { createTestDb } from './testDb';

const day = '2026-12-31';
const point = (seq: number): RunPoint => ({
  seq,
  at: 1000 + seq * 1000,
  lat: 20.46 + seq / 10_000,
  lng: 85.88,
  accuracy: 4.5,
  segment: 0,
  distanceM: seq * 11.12,
  runM: seq * 10,
  movingMs: seq * 1000,
});
const totals: RunTotals = {
  endedAt: 9000,
  distanceM: 5012.4,
  runM: 4900,
  movingMs: 1_600_000,
  longestGapMs: 4000,
  kcal: 343,
  steps: 5100,
  fastestKmMs: 305_000,
  sketch: 'M0 0L100 100',
};

let db: Db;
beforeEach(async () => {
  db = createTestDb();
  await migrate(db);
});

it('upgrades a Phase 2 database and turns the street map on', async () => {
  const old = createTestDb();
  await migrate(old, 2);
  await old.execAsync("UPDATE settings SET step_goal = 9000; INSERT INTO water_log VALUES (1, '2026-12-30', 250, 1);");
  await migrate(old);
  const row = await old.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  expect(row?.user_version).toBe(SCHEMA_VERSION);
  expect(await getSettings(old)).toMatchObject({ stepGoal: 9000, streetMap: true });

  await saveSettings(old, { ...(await getSettings(old)), streetMap: false });
  expect((await getSettings(old)).streetMap).toBe(false);
});

it('gives back every point exactly as saved', async () => {
  const id = await createRun(db, day, 1000);
  for (const seq of [0, 1, 2]) await savePoint(db, id, point(seq));
  await savePoint(db, id, point(2)); // a retry after an error must not add it twice
  expect(await getPoints(db, id)).toEqual([point(0), point(1), point(2)]);
});

it('finds an unfinished run after a crash, and only shows finished ones in the list', async () => {
  const id = await createRun(db, day, 1000);
  await saveStepsAtStart(db, id, 4200);
  await savePoint(db, id, point(0));
  expect(await getOpenRun(db)).toEqual({ id, startedAt: 1000, stepsAtStart: 4200 });
  expect(await getRuns(db, 10)).toEqual([]);
  expect(await getRun(db, id)).toBeNull();

  await finishRun(db, id, totals);
  expect(await getOpenRun(db)).toBeNull();
  expect(await getRun(db, id)).toEqual({ id, day, startedAt: 1000, ...totals });
});

it('never records two runs at once', async () => {
  await createRun(db, day, 1000);
  await expect(createRun(db, day, 2000)).rejects.toThrow();
});

it('adds up one day and lists newest first', async () => {
  for (const [startedAt, on] of [[1, '2026-12-30'], [2, day], [3, day]] as const) {
    await finishRun(db, await createRun(db, on, startedAt), totals);
  }
  expect(await getDayRuns(db, day)).toEqual([
    { kcal: 343, steps: 5100 },
    { kcal: 343, steps: 5100 },
  ]);
  expect((await getRuns(db, 2)).map((r) => r.startedAt)).toEqual([3, 2]);
});

it('deletes a run together with its route', async () => {
  const id = await createRun(db, day, 1000);
  await savePoint(db, id, point(0));
  await deleteRun(db, id);
  expect(await getOpenRun(db)).toBeNull();
  expect(await getPoints(db, id)).toEqual([]);
});
