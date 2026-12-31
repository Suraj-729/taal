import type { DayGoals } from '@/logic/goals';
import type { CounterReading } from '@/logic/stepCounter';

import type { DayRecord, Db, StepSource } from './types';

const HISTORY_DAYS = 400;

/** Newest first: every day with steps or water. A negative limit means all of them. */
export function getDays(db: Db, limit = HISTORY_DAYS): Promise<DayRecord[]> {
  return db.getAllAsync<DayRecord>(
    `WITH days AS (SELECT day FROM daily_steps UNION SELECT day FROM water_log)
     SELECT days.day AS day,
            COALESCE(s.steps, 0) AS steps,
            COALESCE((SELECT SUM(ml) FROM water_log w WHERE w.day = days.day), 0) AS waterMl,
            g.step_goal AS stepGoal,
            g.water_goal_ml AS waterGoalMl
     FROM days
     LEFT JOIN daily_steps s ON s.day = days.day
     LEFT JOIN daily_goals g ON g.day = days.day
     ORDER BY days.day DESC LIMIT ?`,
    [limit],
  );
}

export async function getLastStepsDay(db: Db, source: StepSource): Promise<string | null> {
  const row = await db.getFirstAsync<{ day: string | null }>(
    'SELECT MAX(day) AS day FROM daily_steps WHERE source = ?',
    [source],
  );
  return row?.day ?? null;
}

/** Health Connect gives finished day totals, so each one replaces what was stored. */
export async function saveStepTotals(
  db: Db,
  totals: readonly { day: string; steps: number }[],
  now: number,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const { day, steps } of totals) {
      await db.runAsync(
        `INSERT INTO daily_steps (day, steps, source, updated_at) VALUES (?, ?, 'healthConnect', ?)
         ON CONFLICT (day) DO UPDATE SET
           steps = excluded.steps, source = excluded.source, updated_at = excluded.updated_at`,
        [day, Math.round(steps), now],
      );
    }
  });
}

export function getCounterReading(db: Db): Promise<CounterReading | null> {
  return db.getFirstAsync<CounterReading>(
    'SELECT total, booted_at AS bootedAt, read_at AS readAt FROM step_counter WHERE id = 1',
  );
}

/** The new steps and the reading they came from are saved together, so none count twice. */
export async function addCountedSteps(
  db: Db,
  added: ReadonlyMap<string, number>,
  reading: CounterReading,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const [day, steps] of added) {
      await db.runAsync(
        `INSERT INTO daily_steps (day, steps, source, updated_at) VALUES (?, ?, 'sensor', ?)
         ON CONFLICT (day) DO UPDATE SET
           steps = steps + excluded.steps, updated_at = excluded.updated_at`,
        [day, steps, reading.readAt],
      );
    }
    await db.runAsync(
      `INSERT INTO step_counter (id, total, booted_at, read_at) VALUES (1, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         total = excluded.total, booted_at = excluded.booted_at, read_at = excluded.read_at`,
      [reading.total, Math.round(reading.bootedAt), reading.readAt],
    );
  });
}

export async function addWater(db: Db, day: string, ml: number, now: number): Promise<void> {
  await db.runAsync('INSERT INTO water_log (day, ml, logged_at) VALUES (?, ?, ?)', [day, ml, now]);
}

export async function removeLastWater(db: Db, day: string): Promise<void> {
  await db.runAsync(
    'DELETE FROM water_log WHERE id = (SELECT MAX(id) FROM water_log WHERE day = ?)',
    [day],
  );
}

export async function saveDayGoals(db: Db, day: string, goals: DayGoals): Promise<void> {
  await db.runAsync(
    `INSERT INTO daily_goals (day, step_goal, water_goal_ml) VALUES (?, ?, ?)
     ON CONFLICT (day) DO UPDATE SET
       step_goal = excluded.step_goal, water_goal_ml = excluded.water_goal_ml`,
    [day, goals.stepGoal, goals.waterGoalMl],
  );
}

export async function wasCelebrated(db: Db, day: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ celebrated: number }>(
    'SELECT celebrated FROM daily_goals WHERE day = ?',
    [day],
  );
  return row?.celebrated === 1;
}

export async function markCelebrated(db: Db, day: string): Promise<void> {
  await db.runAsync('UPDATE daily_goals SET celebrated = 1 WHERE day = ?', [day]);
}
