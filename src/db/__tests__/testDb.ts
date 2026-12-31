import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import type { Db } from '../types';

/** Runs the app's real SQL on Node's built-in SQLite. */
export function createTestDb(): Db {
  const raw = new DatabaseSync(':memory:');
  const db = {
    execAsync: async (sql: string) => raw.exec(sql),
    runAsync: async (sql: string, params: SQLInputValue[] = []) => {
      const result = raw.prepare(sql).run(...params);
      return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
    },
    getFirstAsync: async (sql: string, params: SQLInputValue[] = []) => {
      const row = raw.prepare(sql).get(...params);
      return row ? { ...row } : null;
    },
    getAllAsync: async (sql: string, params: SQLInputValue[] = []) =>
      raw.prepare(sql).all(...params).map((row) => ({ ...row })),
    withTransactionAsync: async (task: () => Promise<void>) => {
      raw.exec('BEGIN');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return db as unknown as Db;
}
