import type { RunPoint } from '@/logic/run';

import { addWater, saveStepTotals } from '../dayQueries';
import { migrate, SCHEMA_VERSION } from '../migrations';
import { getBestSteps, getDayStats, getFirstDay } from '../progressQueries';
import { createRun, fillFastestKm, finishRun, getRun, getRunBests, savePoint } from '../runQueries';
import type { Db } from '../types';
import { createTestDb } from './testDb';

let db: Db;
beforeEach(async () => {
  db = createTestDb();
  await migrate(db);
});

const day = '2026-12-31';
const run = async (on: string, at: number, distanceM: number, fastestKmMs: number) => {
  const id = await createRun(db, on, at);
  await finishRun(db, id, {
    endedAt: at + 1, distanceM, runM: distanceM, movingMs: 1, longestGapMs: 0, kcal: 1, steps: 1,
    fastestKmMs, sketch: '',
  });
  return id;
};
const eat = (on: string, kcal: number, fibre: number | null) =>
  db.runAsync(
    `INSERT INTO food_log (day, food, name, source, serving, serving_g, quantity, kcal, protein_g,
       carbs_g, fat_g, fibre_g, logged_at) VALUES (?, 'x', 'x', 'x', 'g', 1, 1, ?, 10, 1, 1, ?, 1)`,
    [on, kcal, fibre],
  );

it('adds up each day and leaves empty what was never recorded', async () => {
  await saveStepTotals(db, [{ day, steps: 5000 }, { day: '2026-12-30', steps: 0 }], 1);
  await run(day, 1, 3000, 300_000);
  await run(day, 10, 2000, 310_000);
  await createRun(db, day, 99); // still going, so it doesn't count yet
  await eat(day, 300, 4);
  await eat(day, 200, null);
  await addWater(db, '2026-12-29', 250, 1);
  await addWater(db, '2026-12-20', 250, 1); // outside

  const stats = await getDayStats(db, '2026-12-25', day);
  expect([...stats.keys()].sort()).toEqual(['2026-12-29', day]);
  expect(stats.get(day)).toEqual({
    day, steps: 5000, runM: 5000, kcal: 500, protein: 20, fibre: 4, waterMl: null,
  });
  expect(stats.get('2026-12-29')).toMatchObject({ steps: null, runM: null, kcal: null, waterMl: 250 });
  expect(await getFirstDay(db)).toBe('2026-12-20');
});

it('has nothing to say about an empty app', async () => {
  expect(await getFirstDay(db)).toBeNull();
  expect(await getBestSteps(db)).toBeNull();
  expect(await getRunBests(db)).toEqual({ longest: null, fastest: null, runs: 0 });
});

it('finds bests, and the first to get there keeps the title', async () => {
  const first = await run('2026-12-01', 1, 5000, 330_000);
  await run('2026-12-02', 2, 5000, 330_000);
  const short = await run('2026-12-03', 3, 900, 0);
  const bests = await getRunBests(db);
  expect([bests.longest?.id, bests.fastest?.id, bests.runs]).toEqual([first, first, 3]);
  const quick = await run('2026-12-04', 4, 1200, 290_000);
  expect((await getRunBests(db)).fastest?.id).toBe(quick);
  expect((await getRunBests(db, quick)).fastest?.id).toBe(first);
  expect(short).toBeGreaterThan(0);

  await saveStepTotals(db, [{ day: '2026-12-05', steps: 9000 }, { day: '2026-12-06', steps: 9000 }], 1);
  expect(await getBestSteps(db)).toEqual({ day: '2026-12-05', steps: 9000 });
});

it('upgrades a Phase 4 database and works out the quickest km of old runs', async () => {
  const old = createTestDb();
  await migrate(old, 4);
  await old.execAsync(`
    INSERT INTO runs (id, day, started_at, ended_at, distance_m) VALUES (1, '${day}', 1, 2, 2100), (2, '${day}', 3, 4, 400);`);
  await migrate(old);
  expect((await old.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(SCHEMA_VERSION);
  const point = (seq: number, distanceM: number, movingMs: number): RunPoint => ({
    seq, at: movingMs, lat: 0, lng: 0, accuracy: 5, segment: 0, distanceM, runM: distanceM, movingMs,
  });
  for (const p of [point(0, 0, 0), point(1, 1000, 400_000), point(2, 2100, 790_000)]) await savePoint(old, 1, p);
  await savePoint(old, 2, point(0, 0, 0));

  expect((await getRun(old, 1))?.fastestKmMs).toBeNull();
  await fillFastestKm(old);
  expect((await getRun(old, 1))?.fastestKmMs).toBe(354_545); // 1 km out of the last 1.1 km in 390 s
  expect((await getRun(old, 2))?.fastestKmMs).toBe(0);
});
