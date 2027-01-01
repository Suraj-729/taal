import type { Db, Profile, Settings, WeightEntry } from './types';

export function getProfile(db: Db): Promise<Profile | null> {
  return db.getFirstAsync<Profile>(
    `SELECT name, age_when_set AS ageWhenSet, age_set_on AS ageSetOn, sex,
            height_cm AS heightCm, activity, goal, diet
     FROM profile WHERE id = 1`,
  );
}

export async function saveProfile(db: Db, p: Profile): Promise<void> {
  await db.runAsync(
    `INSERT INTO profile (id, name, age_when_set, age_set_on, sex, height_cm, activity, goal, diet)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       name = excluded.name, age_when_set = excluded.age_when_set,
       age_set_on = excluded.age_set_on, sex = excluded.sex, height_cm = excluded.height_cm,
       activity = excluded.activity, goal = excluded.goal, diet = excluded.diet`,
    [p.name, p.ageWhenSet, p.ageSetOn, p.sex, p.heightCm, p.activity, p.goal, p.diet],
  );
}

export async function getSettings(db: Db): Promise<Settings> {
  type Flag = 'streetMap' | 'cardBackground' | 'cycleDiary' | 'cycleLock';
  type Row = Omit<Settings, Flag> & Record<Flag, number>;
  const row = await db.getFirstAsync<Row>(
    `SELECT height_unit AS heightUnit, weight_unit AS weightUnit, bmi_standard AS bmiStandard,
            loss_pace AS lossPace, protein_per_kg AS proteinPerKg, fibre_per_1000 AS fibrePer1000,
            step_goal AS stepGoal, water_goal_ml AS waterGoalMl, street_map AS streetMap,
            quiet_from AS quietFrom, quiet_to AS quietTo, card_background AS cardBackground,
            card_sticker AS cardSticker, cycle_diary AS cycleDiary, cycle_lock AS cycleLock
     FROM settings WHERE id = 1`,
  );
  if (!row) throw new Error('Settings row is missing');
  return {
    ...row,
    streetMap: row.streetMap === 1,
    cardBackground: row.cardBackground === 1,
    cycleDiary: row.cycleDiary === 1,
    cycleLock: row.cycleLock === 1,
  };
}

export async function saveSettings(db: Db, s: Settings): Promise<void> {
  await db.runAsync(
    `UPDATE settings SET height_unit = ?, weight_unit = ?, bmi_standard = ?, loss_pace = ?,
       protein_per_kg = ?, fibre_per_1000 = ?, step_goal = ?, water_goal_ml = ?, street_map = ?,
       quiet_from = ?, quiet_to = ?, card_background = ?, card_sticker = ?,
       cycle_diary = ?, cycle_lock = ?
     WHERE id = 1`,
    [
      s.heightUnit,
      s.weightUnit,
      s.bmiStandard,
      s.lossPace,
      s.proteinPerKg,
      s.fibrePer1000,
      s.stepGoal,
      s.waterGoalMl,
      s.streetMap ? 1 : 0,
      s.quietFrom,
      s.quietTo,
      s.cardBackground ? 1 : 0,
      s.cardSticker,
      s.cycleDiary ? 1 : 0,
      s.cycleLock ? 1 : 0,
    ],
  );
}

/** Newest first. */
export function getWeights(db: Db): Promise<WeightEntry[]> {
  return db.getAllAsync<WeightEntry>('SELECT day, kg FROM weight_log ORDER BY day DESC');
}

/** One weight per day: logging again on the same day replaces it. */
export async function saveWeight(db: Db, entry: WeightEntry, loggedAt: number): Promise<void> {
  await db.runAsync(
    `INSERT INTO weight_log (day, kg, logged_at) VALUES (?, ?, ?)
     ON CONFLICT (day) DO UPDATE SET kg = excluded.kg, logged_at = excluded.logged_at`,
    [entry.day, entry.kg, loggedAt],
  );
}

export async function deleteWeight(db: Db, day: string): Promise<void> {
  await db.runAsync('DELETE FROM weight_log WHERE day = ?', [day]);
}

export async function saveOnboarding(
  db: Db,
  profile: Profile,
  settings: Settings,
  weight: WeightEntry,
  loggedAt: number,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await saveProfile(db, profile);
    await saveSettings(db, settings);
    await saveWeight(db, weight, loggedAt);
  });
}
