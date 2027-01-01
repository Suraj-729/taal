import type { Nutrients } from '@/logic/food';
import type { Feeling, MealEntry, MealNote } from '@/logic/meal';

import type { Db } from './types';

/** Oldest first, from a day on. */
export async function getMealEntries(db: Db, from: string): Promise<MealEntry[]> {
  const rows = await db.getAllAsync<
    Pick<MealEntry, 'id' | 'name' | 'day' | 'loggedAt'> & Pick<Nutrients, 'kcal' | 'carbs' | 'fibre'>
  >(
    `SELECT id, name, day, logged_at AS loggedAt, kcal, carbs_g AS carbs, fibre_g AS fibre
     FROM food_log WHERE day >= ? ORDER BY logged_at, id`,
    [from],
  );
  return rows.map(({ kcal, carbs, fibre, ...entry }) => ({ ...entry, nutrients: { kcal, carbs, fibre } }));
}

export const getMealNotes = (db: Db, from: string): Promise<MealNote[]> =>
  db.getAllAsync<{ foodId: number; eatenAt: number; feeling: Feeling | null }>(
    `SELECT food_id AS foodId, eaten_at AS eatenAt, feeling FROM meal_notes
     WHERE food_id IN (SELECT id FROM food_log WHERE day >= ?) ORDER BY food_id`,
    [from],
  );

/** One note per meal: what was said before about any of its foods is replaced. */
export async function saveMealNote(db: Db, ids: readonly number[], note: Omit<MealNote, 'foodId'>): Promise<void> {
  const [first] = ids;
  if (first === undefined) return;
  await db.withTransactionAsync(async () => {
    for (const id of ids) await db.runAsync('DELETE FROM meal_notes WHERE food_id = ?', [id]);
    await db.runAsync('INSERT INTO meal_notes (food_id, eaten_at, feeling) VALUES (?, ?, ?)', [
      first,
      note.eatenAt,
      note.feeling,
    ]);
  });
}
