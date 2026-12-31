import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { migrate } from './migrations';

const DATABASE_NAME = 'taal.db';

let opening: Promise<SQLiteDatabase> | null = null;

async function open(): Promise<SQLiteDatabase> {
  const db = await openDatabaseAsync(DATABASE_NAME);
  try {
    await db.execAsync('PRAGMA journal_mode = WAL');
    await migrate(db);
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}

/** One shared connection. It lives outside React so background tracking can use it too. */
export function getDb(): Promise<SQLiteDatabase> {
  opening ??= open().catch((error: unknown) => {
    opening = null; // let a retry start fresh
    throw error;
  });
  return opening;
}

/** Removes the file itself, so tables added in later versions are always covered. */
export async function eraseDatabase(): Promise<void> {
  const db = await getDb();
  await db.closeAsync();
  opening = null;
  await deleteDatabaseAsync(DATABASE_NAME);
}
