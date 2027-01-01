import type { Db } from './types';

/** One month of the diary, as it lies in the database: unreadable without its key. */
export interface SealedMonth {
  month: string;
  sealed: string;
}

export const getSealedMonths = (db: Db): Promise<SealedMonth[]> =>
  db.getAllAsync<SealedMonth>('SELECT month, sealed FROM private_log ORDER BY month');

export async function hasDiary(db: Db): Promise<boolean> {
  return (await db.getFirstAsync('SELECT 1 FROM private_log LIMIT 1')) !== null;
}

/** Null takes a month away. All of it is saved, or nothing. */
export async function saveSealedMonths(
  db: Db,
  months: readonly { month: string; sealed: string | null }[],
): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const { month, sealed } of months) {
      if (sealed === null) await db.runAsync('DELETE FROM private_log WHERE month = ?', [month]);
      else {
        await db.runAsync(
          'INSERT INTO private_log (month, sealed) VALUES (?, ?) ON CONFLICT (month) DO UPDATE SET sealed = excluded.sealed',
          [month, sealed],
        );
      }
    }
  });
}

/** Swaps the whole diary for another one. */
export async function replaceSealedMonths(db: Db, months: readonly SealedMonth[]): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM private_log');
    for (const { month, sealed } of months) {
      await db.runAsync('INSERT INTO private_log (month, sealed) VALUES (?, ?)', [month, sealed]);
    }
  });
}
