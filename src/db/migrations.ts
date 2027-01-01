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

  // 2: steps, water, daily goals
  `
  ALTER TABLE settings ADD COLUMN step_goal INTEGER NOT NULL DEFAULT 7000
    CHECK (step_goal BETWEEN 1000 AND 50000);
  ALTER TABLE settings ADD COLUMN water_goal_ml INTEGER NOT NULL DEFAULT 2000
    CHECK (water_goal_ml BETWEEN 250 AND 6000);

  CREATE TABLE daily_steps (
    day TEXT PRIMARY KEY,
    steps INTEGER NOT NULL CHECK (steps >= 0),
    source TEXT NOT NULL CHECK (source IN ('healthConnect', 'sensor')),
    updated_at INTEGER NOT NULL
  ) STRICT;

  -- The last look at the phone's own step counter, used only without Health Connect.
  CREATE TABLE step_counter (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    total REAL NOT NULL,
    booted_at INTEGER NOT NULL,
    read_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE water_log (
    id INTEGER PRIMARY KEY,
    day TEXT NOT NULL,
    ml INTEGER NOT NULL CHECK (ml > 0),
    logged_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX water_log_day ON water_log (day);

  -- Goals as they stood on each day, so changing one later never rewrites a streak.
  CREATE TABLE daily_goals (
    day TEXT PRIMARY KEY,
    step_goal INTEGER NOT NULL,
    water_goal_ml INTEGER NOT NULL,
    celebrated INTEGER NOT NULL DEFAULT 0 CHECK (celebrated IN (0, 1))
  ) STRICT;
  `,

  // 3: runs
  `
  ALTER TABLE settings ADD COLUMN street_map INTEGER NOT NULL DEFAULT 1
    CHECK (street_map IN (0, 1));

  -- ended_at stays empty while recording. The totals are filled in when the run is finished:
  -- until then every saved point carries its own.
  CREATE TABLE runs (
    id INTEGER PRIMARY KEY,
    day TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    steps_at_start INTEGER,
    distance_m REAL NOT NULL DEFAULT 0 CHECK (distance_m >= 0),
    run_m REAL NOT NULL DEFAULT 0 CHECK (run_m >= 0),
    moving_ms INTEGER NOT NULL DEFAULT 0 CHECK (moving_ms >= 0),
    longest_gap_ms INTEGER NOT NULL DEFAULT 0,
    kcal REAL NOT NULL DEFAULT 0,
    steps INTEGER NOT NULL DEFAULT 0,
    sketch TEXT NOT NULL DEFAULT ''
  ) STRICT;
  CREATE INDEX runs_started ON runs (started_at);
  CREATE UNIQUE INDEX one_open_run ON runs ((1)) WHERE ended_at IS NULL;

  CREATE TABLE run_points (
    run_id INTEGER NOT NULL REFERENCES runs (id),
    seq INTEGER NOT NULL,
    at INTEGER NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    accuracy REAL NOT NULL,
    segment INTEGER NOT NULL,
    distance_m REAL NOT NULL,
    run_m REAL NOT NULL,
    moving_ms INTEGER NOT NULL,
    PRIMARY KEY (run_id, seq)
  ) STRICT, WITHOUT ROWID;
  `,
  // 4: food
  `
  -- Foods people add themselves, per 100 g. The built-in list ships with the app, in src/data/foods.ts.
  -- AUTOINCREMENT so a deleted food's number is never given to another one.
  CREATE TABLE my_foods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    serving_g REAL NOT NULL CHECK (serving_g > 0),
    kcal REAL NOT NULL CHECK (kcal >= 0),
    protein_g REAL NOT NULL CHECK (protein_g >= 0),
    carbs_g REAL NOT NULL CHECK (carbs_g >= 0),
    fat_g REAL NOT NULL CHECK (fat_g >= 0),
    fibre_g REAL CHECK (fibre_g >= 0)
  ) STRICT;

  CREATE TABLE favourite_foods (
    food TEXT PRIMARY KEY,
    added_at INTEGER NOT NULL
  ) STRICT;

  -- Each entry keeps its own copy of the numbers and where they came from, so changing or
  -- deleting a food later never rewrites a past day.
  CREATE TABLE food_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL,
    food TEXT NOT NULL,
    name TEXT NOT NULL,
    source TEXT NOT NULL,
    serving TEXT NOT NULL,
    serving_g REAL NOT NULL CHECK (serving_g > 0),
    quantity REAL NOT NULL CHECK (quantity > 0),
    kcal REAL NOT NULL CHECK (kcal >= 0),
    protein_g REAL NOT NULL CHECK (protein_g >= 0),
    carbs_g REAL NOT NULL CHECK (carbs_g >= 0),
    fat_g REAL NOT NULL CHECK (fat_g >= 0),
    fibre_g REAL CHECK (fibre_g >= 0),
    logged_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX food_log_day ON food_log (day);
  CREATE INDEX food_log_food ON food_log (food);
  `,

  // 5: personal bests
  `
  -- The quickest full km. 0 means the run was too short for one. Empty means it isn't worked out
  -- yet: runs from before this version are filled in the first time bests are shown.
  ALTER TABLE runs ADD COLUMN fastest_km_ms INTEGER CHECK (fastest_km_ms >= 0);
  `,

  // 6: reminders, badges and the look of the share card
  `
  -- Minutes after midnight.
  ALTER TABLE settings ADD COLUMN quiet_from INTEGER NOT NULL DEFAULT 1320
    CHECK (quiet_from BETWEEN 0 AND 1439);
  ALTER TABLE settings ADD COLUMN quiet_to INTEGER NOT NULL DEFAULT 420
    CHECK (quiet_to BETWEEN 0 AND 1439);
  ALTER TABLE settings ADD COLUMN card_background INTEGER NOT NULL DEFAULT 1
    CHECK (card_background IN (0, 1));
  ALTER TABLE settings ADD COLUMN card_sticker TEXT NOT NULL DEFAULT 'runner';

  -- Only the ones that were changed. The rest use the app's own defaults.
  CREATE TABLE reminders (
    kind TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
    minute INTEGER NOT NULL CHECK (minute BETWEEN 0 AND 1439)
  ) STRICT;

  -- What the phone was told to show and when, so a day never goes over its limit.
  CREATE TABLE reminder_plan (
    kind TEXT NOT NULL,
    at INTEGER NOT NULL,
    PRIMARY KEY (kind, at)
  ) STRICT, WITHOUT ROWID;

  -- Once earned, a badge stays, even if the run behind it is deleted.
  CREATE TABLE badges (
    badge TEXT PRIMARY KEY,
    day TEXT NOT NULL,
    seen INTEGER NOT NULL DEFAULT 0 CHECK (seen IN (0, 1))
  ) STRICT;
  `,

  // 7: how meals feel
  `
  -- What the person said about a meal. A meal is worked out from food_log, so this hangs on one of
  -- its entries. Not a foreign key: removing that entry hands the note to another one (removeFood).
  CREATE TABLE meal_notes (
    food_id INTEGER PRIMARY KEY,
    eaten_at INTEGER NOT NULL,
    feeling TEXT CHECK (feeling IN ('awake', 'normal', 'sleepy'))
  ) STRICT;
  CREATE INDEX food_log_logged ON food_log (logged_at);
  `,

  // 8: the cycle diary
  `
  ALTER TABLE settings ADD COLUMN cycle_diary INTEGER NOT NULL DEFAULT 0 CHECK (cycle_diary IN (0, 1));
  ALTER TABLE settings ADD COLUMN cycle_lock INTEGER NOT NULL DEFAULT 1 CHECK (cycle_lock IN (0, 1));

  -- One month of the diary each, sealed with a key that is not in this file (services/diary.ts).
  CREATE TABLE private_log (
    month TEXT PRIMARY KEY,
    sealed TEXT NOT NULL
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
