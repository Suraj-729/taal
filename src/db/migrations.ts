import type { Db } from './types';

/**
 * One entry per schema version. Never edit an entry that has shipped: add a new one.
 */
const MIGRATIONS: readonly string[] = [
  // 1: profile, settings, weight log
  `
  CREATE TABLE profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    name TEXT NOT NULL,
    age_when_set INTEGER NOT NULL CHECK (age_when_set BETWEEN 13 AND 120),
    age_set_on TEXT NOT NULL,
    sex TEXT NOT NULL CHECK (sex IN ('male', 'female')),
    height_cm REAL NOT NULL CHECK (height_cm BETWEEN 90 AND 260),
    activity TEXT NOT NULL CHECK (activity IN ('light', 'runner', 'strength')),
    goal TEXT NOT NULL CHECK (goal IN ('lose', 'maintain', 'gain')),
    diet TEXT NOT NULL CHECK (diet IN ('veg', 'nonveg'))
  ) STRICT;

  CREATE TABLE settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    height_unit TEXT NOT NULL DEFAULT 'cm' CHECK (height_unit IN ('cm', 'ft')),
    weight_unit TEXT NOT NULL DEFAULT 'kg' CHECK (weight_unit IN ('kg', 'lb')),
    bmi_standard TEXT NOT NULL DEFAULT 'indian' CHECK (bmi_standard IN ('indian', 'who')),
    loss_pace REAL NOT NULL DEFAULT 0.5 CHECK (loss_pace > 0 AND loss_pace <= 0.5),
    protein_per_kg REAL,
    fibre_per_1000 REAL
  ) STRICT;
  INSERT INTO settings (id) VALUES (1);

  CREATE TABLE weight_log (
    day TEXT PRIMARY KEY,
    kg REAL NOT NULL CHECK (kg BETWEEN 20 AND 400),
    logged_at INTEGER NOT NULL
  ) STRICT;
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

export async function migrate(db: Db, target: number = SCHEMA_VERSION): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const from = row?.user_version ?? 0;
  if (from > target) {
    throw new Error(`Database is version ${from}, but this app only knows version ${target}`);
  }
  for (let version = from + 1; version <= target; version++) {
    const sql = MIGRATIONS[version - 1];
    if (sql === undefined) throw new Error(`No migration for version ${version}`);
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
      await db.execAsync(`PRAGMA user_version = ${version}`);
    });
  }
}
