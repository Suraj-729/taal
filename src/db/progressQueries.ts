import type { DayStats } from '@/logic/progress';

import type { Db } from './types';

/**
 * Everything recorded from one day to another, by day. A step count of zero is what the phone
 * reports when it wasn't counting, so it is left empty like any other day without data.
 */
export async function getDayStats(db: Db, from: string, to: string): Promise<Map<string, DayStats>> {
  const rows = await db.getAllAsync<DayStats>(
    `WITH
       step AS (SELECT day, steps FROM daily_steps WHERE steps > 0 AND day BETWEEN ?1 AND ?2),
       ran AS (SELECT day, SUM(distance_m) AS m FROM runs
               WHERE ended_at IS NOT NULL AND day BETWEEN ?1 AND ?2 GROUP BY day),
       ate AS (SELECT day, SUM(kcal) AS kcal, SUM(protein_g) AS protein,
                      SUM(COALESCE(fibre_g, 0)) AS fibre
               FROM food_log WHERE day BETWEEN ?1 AND ?2 GROUP BY day),
       drank AS (SELECT day, SUM(ml) AS ml FROM water_log WHERE day BETWEEN ?1 AND ?2 GROUP BY day),
       days AS (SELECT day FROM step UNION SELECT day FROM ran
                UNION SELECT day FROM ate UNION SELECT day FROM drank)
     SELECT days.day AS day, step.steps AS steps, ran.m AS runM, ate.kcal AS kcal,
            ate.protein AS protein, ate.fibre AS fibre, drank.ml AS waterMl
     FROM days
     LEFT JOIN step ON step.day = days.day
     LEFT JOIN ran ON ran.day = days.day
     LEFT JOIN ate ON ate.day = days.day
     LEFT JOIN drank ON drank.day = days.day`,
    [from, to],
  );
  return new Map(rows.map((row) => [row.day, row]));
}

/** The first day with anything to show. Null when nothing was ever recorded. */
export async function getFirstDay(db: Db): Promise<string | null> {
  const row = await db.getFirstAsync<{ day: string | null }>(
    `SELECT MIN(day) AS day FROM (
       SELECT MIN(day) AS day FROM daily_steps WHERE steps > 0
       UNION ALL SELECT MIN(day) FROM runs WHERE ended_at IS NOT NULL
       UNION ALL SELECT MIN(day) FROM food_log
       UNION ALL SELECT MIN(day) FROM water_log)`,
  );
  return row?.day ?? null;
}

export interface BestSteps {
  day: string;
  steps: number;
}

/** The day with the most steps. The first to get there keeps the title. */
export function getBestSteps(db: Db): Promise<BestSteps | null> {
  return db.getFirstAsync<BestSteps>(
    'SELECT day, steps FROM daily_steps WHERE steps > 0 ORDER BY steps DESC, day LIMIT 1',
  );
}
