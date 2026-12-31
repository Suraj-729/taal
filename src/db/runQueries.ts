import type { RunPoint } from '@/logic/run';

import type { Db, OpenRun, Run } from './types';

const RUN_COLUMNS = `id, day, started_at AS startedAt, ended_at AS endedAt, distance_m AS distanceM,
  run_m AS runM, moving_ms AS movingMs, longest_gap_ms AS longestGapMs, kcal, steps, sketch`;
const POINT_COLUMNS = `seq, at, lat, lng, accuracy, segment, distance_m AS distanceM,
  run_m AS runM, moving_ms AS movingMs`;

export async function createRun(db: Db, day: string, startedAt: number): Promise<number> {
  const { lastInsertRowId } = await db.runAsync('INSERT INTO runs (day, started_at) VALUES (?, ?)', [
    day,
    startedAt,
  ]);
  return lastInsertRowId;
}

export async function saveStepsAtStart(db: Db, id: number, steps: number): Promise<void> {
  await db.runAsync('UPDATE runs SET steps_at_start = ? WHERE id = ?', [steps, id]);
}

/** One plain insert, so a point is safe on disk before the next reading arrives. */
export async function savePoint(db: Db, runId: number, p: RunPoint): Promise<void> {
  await db.runAsync(
    `INSERT INTO run_points
       (run_id, seq, at, lat, lng, accuracy, segment, distance_m, run_m, moving_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (run_id, seq) DO NOTHING`,
    [
      runId,
      p.seq,
      Math.round(p.at),
      p.lat,
      p.lng,
      p.accuracy,
      p.segment,
      p.distanceM,
      p.runM,
      Math.round(p.movingMs),
    ],
  );
}

export function getOpenRun(db: Db): Promise<OpenRun | null> {
  return db.getFirstAsync<OpenRun>(
    `SELECT id, started_at AS startedAt, steps_at_start AS stepsAtStart
     FROM runs WHERE ended_at IS NULL`,
  );
}

export type RunTotals = Omit<Run, 'id' | 'day' | 'startedAt'>;

export async function finishRun(db: Db, id: number, t: RunTotals): Promise<void> {
  await db.runAsync(
    `UPDATE runs SET ended_at = ?, distance_m = ?, run_m = ?, moving_ms = ?, longest_gap_ms = ?,
       kcal = ?, steps = ?, sketch = ? WHERE id = ?`,
    [
      Math.round(t.endedAt),
      t.distanceM,
      t.runM,
      Math.round(t.movingMs),
      Math.round(t.longestGapMs),
      t.kcal,
      t.steps,
      t.sketch,
      id,
    ],
  );
}

export async function deleteRun(db: Db, id: number): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM run_points WHERE run_id = ?', [id]);
    await db.runAsync('DELETE FROM runs WHERE id = ?', [id]);
  });
}

/** Finished runs, newest first. */
export function getRuns(db: Db, limit: number): Promise<Run[]> {
  return db.getAllAsync<Run>(
    `SELECT ${RUN_COLUMNS} FROM runs WHERE ended_at IS NOT NULL ORDER BY started_at DESC LIMIT ?`,
    [limit],
  );
}

export function getRun(db: Db, id: number): Promise<Run | null> {
  return db.getFirstAsync<Run>(
    `SELECT ${RUN_COLUMNS} FROM runs WHERE id = ? AND ended_at IS NOT NULL`,
    [id],
  );
}

export function getPoints(db: Db, runId: number): Promise<RunPoint[]> {
  return db.getAllAsync<RunPoint>(
    `SELECT ${POINT_COLUMNS} FROM run_points WHERE run_id = ? ORDER BY seq`,
    [runId],
  );
}

/** What the day's finished runs add to its totals. */
export function getDayRuns(db: Db, day: string): Promise<{ kcal: number; steps: number }[]> {
  return db.getAllAsync('SELECT kcal, steps FROM runs WHERE day = ? AND ended_at IS NOT NULL', [
    day,
  ]);
}
