import { FOODS } from '@/data/foods';
import { defaultPortion, portionNutrients } from '@/logic/food';

import { BACKUP_TABLES, BackupError, countRows, readBackup, restoreBackup, writeBackup } from '../backup';
import { getBadgeDays, getEarnedBadges, markBadgesSeen, saveBadges } from '../badgeQueries';
import { addWater, saveDayGoals, saveStepTotals } from '../dayQueries';
import { addFood, getDayFood, getMyFoods, saveMyFood } from '../foodQueries';
import { getMealNotes, saveMealNote } from '../mealQueries';
import { migrate, SCHEMA_VERSION } from '../migrations';
import { getProfile, getSettings, getWeights, saveOnboarding } from '../queries';
import { getReminders, getSentReminders, saveReminder, saveReminderPlan } from '../reminderQueries';
import { createRun, finishRun, getPoints, getRuns, savePoint } from '../runQueries';
import type { Db } from '../types';
import { createTestDb } from './testDb';

const day = '2026-12-31';
const POINTS = 2500; // more than one page

async function fresh(): Promise<Db> {
  const db = createTestDb();
  await migrate(db);
  return db;
}

async function filled(): Promise<Db> {
  const db = await fresh();
  const settings = await getSettings(db);
  await saveOnboarding(
    db,
    { name: 'Test "quoted"\n🏃', ageWhenSet: 25, ageSetOn: day, sex: 'male', heightCm: 172.5, activity: 'runner', goal: 'maintain', diet: 'veg' },
    { ...settings, stepGoal: 9000, cardBackground: false, cardSticker: 'turtle', quietFrom: 1260 },
    { day, kg: 68.25 },
    1,
  );
  await saveStepTotals(db, [{ day, steps: 9500 }], 1);
  await addWater(db, day, 250, 1);
  await saveDayGoals(db, day, { stepGoal: 9000, waterGoalMl: 2000 });
  const run = await createRun(db, day, 1);
  for (let seq = 0; seq < POINTS; seq++) {
    await savePoint(db, run, { seq, at: seq * 1000, lat: 20.46 + seq / 1e6, lng: 85.88, accuracy: 4.2, segment: 0, distanceM: seq * 2, runM: seq * 2, movingMs: seq * 1000 });
  }
  await finishRun(db, run, { endedAt: 9, distanceM: 4998, runM: 4998, movingMs: 2_499_000, longestGapMs: 0, kcal: 340, steps: 4700, fastestKmMs: 500_000, sketch: 'M0 0L1 1' });
  await saveMyFood(db, { name: 'Gone', servingG: 50, per100: { kcal: 1, protein: 1, carbs: 1, fat: 1, fibre: null } });
  await db.runAsync('DELETE FROM my_foods');
  const [food] = FOODS;
  if (!food) throw new Error('No foods');
  const portion = defaultPortion(food);
  const eaten = await addFood(db, day, { food, portion, nutrients: portionNutrients(food.per100, portion) }, 1);
  await saveMealNote(db, [eaten], { eatenAt: 1, feeling: 'sleepy' });
  await saveReminder(db, 'water', { enabled: false, minute: 600 });
  await saveBadges(db, [{ id: 'run-1', day }]);
  await markBadgesSeen(db);
  return db;
}

async function copyOf(db: Db): Promise<string> {
  let text = '';
  await writeBackup(db, day, async (part) => void (text += part));
  return text;
}

it('knows every table, so nothing new is ever left out by accident', async () => {
  const db = await fresh();
  const tables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
  );
  const skipped = ['step_counter', 'reminder_plan', 'private_log']; // the diary goes in unsealed, when asked
  expect(tables.map(({ name }) => name).sort()).toEqual([...BACKUP_TABLES, ...skipped].sort());
});

it('brings everything back exactly, on another phone', async () => {
  const old = await filled();
  await createRun(old, day, 99); // still being recorded, so it stays behind
  const backup = readBackup(await copyOf(old));
  expect(countRows(backup, 'runs')).toBe(1);

  const phone = await fresh();
  await addWater(phone, '2020-01-01', 250, 1);
  await restoreBackup(phone, backup);
  expect(await getProfile(phone)).toEqual(await getProfile(old));
  expect(await getSettings(phone)).toEqual(await getSettings(old));
  expect(await getWeights(phone)).toEqual([{ day, kg: 68.25 }]);
  expect(await getRuns(phone, 9)).toEqual(await getRuns(old, 9));
  expect(await getPoints(phone, 1)).toEqual(await getPoints(old, 1));
  expect(await getDayFood(phone, day)).toEqual(await getDayFood(old, day));
  expect(await getMealNotes(phone, day)).toEqual([{ foodId: 1, eatenAt: 1, feeling: 'sleepy' }]);
  expect(await getReminders(phone)).toEqual(await getReminders(old));
  expect(await getEarnedBadges(phone)).toEqual([{ id: 'run-1', day, seen: true }]);
  expect(await getBadgeDays(phone)).toEqual(await getBadgeDays(old)); // and the water from 2020 is gone
  expect(await copyOf(phone)).toBe(await copyOf(phone));

  // A deleted food's number isn't given to a new one, on the new phone either.
  const key = await saveMyFood(phone, { name: 'New', servingG: 50, per100: { kcal: 1, protein: 1, carbs: 1, fat: 1, fibre: null } });
  const [mine] = await getMyFoods(phone);
  expect(mine?.key).toBe(key);
  expect(key).toMatch(/2$/);
});

it('changes nothing when a copy turns out to be bad halfway', async () => {
  const phone = await filled();
  const before = await copyOf(phone);
  const data = JSON.parse(before);
  const kg = data.tables.weight_log.columns.indexOf('kg');
  data.tables.weight_log.rows[0][kg] = 9000;
  await expect(restoreBackup(phone, readBackup(JSON.stringify(data)))).rejects.toThrow();
  expect(await copyOf(phone)).toBe(before);
});

it('takes a copy from an older version and ignores columns it does not know', async () => {
  const data = JSON.parse(await copyOf(await filled()));
  data.schema = 5;
  delete data.tables.badges;
  delete data.tables.reminders;
  delete data.tables.meal_notes;
  for (const table of ['settings', 'runs']) {
    const { columns, rows } = data.tables[table];
    const at = columns.indexOf(table === 'settings' ? 'card_sticker' : 'fastest_km_ms');
    columns.splice(at, 1);
    rows.forEach((row: unknown[]) => row.splice(at, 1));
  }
  data.tables.water_log.columns.push('x) VALUES (1); DROP TABLE runs; --');
  data.tables.water_log.rows.forEach((row: unknown[]) => row.push(1));
  const phone = await fresh();
  await restoreBackup(phone, readBackup(JSON.stringify(data)));
  expect((await getSettings(phone)).cardSticker).toBe('runner');
  expect((await getRuns(phone, 9))[0]?.fastestKmMs).toBeNull();
  expect(await getEarnedBadges(phone)).toEqual([]);
});

it.each([
  ['other', 'hello'],
  ['other', '{"app":"something else"}'],
  ['other', '[]'],
  ['newer', JSON.stringify({ app: 'taal', schema: SCHEMA_VERSION + 1, savedOn: day, tables: {} })],
  ['broken', JSON.stringify({ app: 'taal', schema: 5, savedOn: day, tables: {} })],
  ['broken', JSON.stringify({ app: 'taal', schema: 5, savedOn: day, tables: { profile: { columns: ['id'], rows: [[1, 2]] } } })],
  ['broken', JSON.stringify({ app: 'taal', schema: 5, savedOn: day, tables: { profile: { columns: ['id'], rows: [[{}]] } } })],
])('says %s for a file it cannot use', (problem, text) => {
  let found: unknown;
  try {
    readBackup(text);
  } catch (error) {
    found = error;
  }
  expect(found).toBeInstanceOf(BackupError);
  expect((found as BackupError).problem).toBe(problem);
});

it('upgrades a Phase 5 database with reminders on and the card as it was', async () => {
  const old = createTestDb();
  await migrate(old, 5);
  await old.execAsync(`UPDATE settings SET step_goal = 8000; INSERT INTO water_log (day, ml, logged_at) VALUES ('${day}', 250, 1);`);
  await migrate(old);
  expect(await getSettings(old)).toMatchObject({ stepGoal: 8000, quietFrom: 1320, quietTo: 420, cardBackground: true, cardSticker: 'runner' });
  expect((await getReminders(old)).meal).toEqual({ enabled: true, minute: 840 });
  expect(await getEarnedBadges(old)).toEqual([]);
});

it('upgrades a 0.7.0 database without touching its food', async () => {
  const old = createTestDb();
  await migrate(old, 6);
  await old.execAsync(`INSERT INTO food_log (day, food, name, source, serving, serving_g, quantity, kcal, protein_g, carbs_g, fat_g, fibre_g, logged_at)
    VALUES ('${day}', 'rice', 'Rice', 'x', 'katori', 100, 2, 260, 5, 56, 1, 1, 1)`);
  const before = await old.getAllAsync('SELECT * FROM food_log');
  await migrate(old);
  expect(await old.getAllAsync('SELECT * FROM food_log')).toEqual(before);
  expect(await getMealNotes(old, day)).toEqual([]);
  expect((await getReminders(old)).awake.enabled).toBe(false);
});

it('remembers which reminders were already due today', async () => {
  const db = await fresh();
  await saveReminderPlan(db, [{ kind: 'meal', at: 50 }, { kind: 'water', at: 150 }, { kind: 'streak', at: 250 }], 0, 10);
  expect(await getSentReminders(db, 0, 160)).toEqual(new Set(['meal', 'water']));
  // A new plan replaces what is to come and keeps what was shown.
  await saveReminderPlan(db, [{ kind: 'recap', at: 300 }], 0, 160);
  expect(await getSentReminders(db, 0, 400)).toEqual(new Set(['meal', 'water', 'recap']));
  await saveReminderPlan(db, [], 1000, 1001);
  expect(await getSentReminders(db, 0, 2000)).toEqual(new Set());
});
