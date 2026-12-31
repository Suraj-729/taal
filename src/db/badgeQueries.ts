import type { BadgeDay, BadgeId } from '@/logic/badges';

import type { Db } from './types';

interface DayRow {
  day: string;
  steps: number;
  waterMl: number;
  stepGoal: number | null;
  waterGoalMl: number | null;
  allGoals: number;
  foodLogged: number;
}

/** Every day with anything on it that a badge can count. */
export async function getBadgeDays(db: Db): Promise<BadgeDay[]> {
  const [days, runs] = await Promise.all([
    db.getAllAsync<DayRow>(
      `WITH days AS (SELECT day FROM daily_steps UNION SELECT day FROM water_log
                     UNION SELECT day FROM food_log UNION SELECT day FROM daily_goals
                     UNION SELECT day FROM runs WHERE ended_at IS NOT NULL),
            drank AS (SELECT day, SUM(ml) AS ml FROM water_log GROUP BY day),
            ate AS (SELECT DISTINCT day FROM food_log)
       SELECT days.day AS day, COALESCE(s.steps, 0) AS steps, COALESCE(drank.ml, 0) AS waterMl,
              g.step_goal AS stepGoal, g.water_goal_ml AS waterGoalMl,
              COALESCE(g.celebrated, 0) AS allGoals, ate.day IS NOT NULL AS foodLogged
       FROM days
       LEFT JOIN daily_steps s ON s.day = days.day
       LEFT JOIN drank ON drank.day = days.day
       LEFT JOIN ate ON ate.day = days.day
       LEFT JOIN daily_goals g ON g.day = days.day
       ORDER BY days.day`,
    ),
    db.getAllAsync<{ day: string; m: number }>(
      'SELECT day, distance_m AS m FROM runs WHERE ended_at IS NOT NULL ORDER BY started_at',
    ),
  ]);
  const byDay = new Map<string, number[]>();
  for (const { day, m } of runs) byDay.set(day, [...(byDay.get(day) ?? []), m]);
  return days.map((row) => ({
    ...row,
    allGoals: row.allGoals === 1,
    foodLogged: row.foodLogged === 1,
    runs: byDay.get(row.day) ?? [],
  }));
}

export interface EarnedBadge {
  id: BadgeId;
  day: string;
  seen: boolean;
}

/** Latest first. */
export async function getEarnedBadges(db: Db): Promise<EarnedBadge[]> {
  const rows = await db.getAllAsync<{ id: BadgeId; day: string; seen: number }>(
    'SELECT badge AS id, day, seen FROM badges ORDER BY day DESC, rowid DESC',
  );
  return rows.map((row) => ({ ...row, seen: row.seen === 1 }));
}

/** A badge earned before keeps its first day. */
export async function saveBadges(db: Db, badges: readonly { id: BadgeId; day: string }[]): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const { id, day } of badges) {
      await db.runAsync('INSERT INTO badges (badge, day) VALUES (?, ?) ON CONFLICT (badge) DO NOTHING', [id, day]);
    }
  });
}

export async function markBadgesSeen(db: Db): Promise<void> {
  await db.runAsync('UPDATE badges SET seen = 1 WHERE seen = 0');
}
