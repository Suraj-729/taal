import { migrate, SCHEMA_VERSION } from '../migrations';
import {
  deleteWeight,
  getProfile,
  getSettings,
  getWeights,
  saveOnboarding,
  saveProfile,
  saveSettings,
  saveWeight,
} from '../queries';
import type { Db, Profile, Settings } from '../types';
import { createTestDb } from './testDb';

const profile: Profile = {
  name: 'Test',
  ageWhenSet: 30,
  ageSetOn: '2026-12-31',
  sex: 'female',
  heightCm: 165,
  activity: 'runner',
  goal: 'maintain',
  diet: 'veg',
};

let db: Db;
beforeEach(async () => {
  db = createTestDb();
  await migrate(db);
});

describe('migrations', () => {
  it('reaches the latest version and is safe to run again', async () => {
    await migrate(db);
    const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    expect(row?.user_version).toBe(SCHEMA_VERSION);
  });

  it('refuses a database from a newer app instead of damaging it', async () => {
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
    await expect(migrate(db)).rejects.toThrow('only knows version');
  });
});

describe('profile and settings', () => {
  it('starts empty with default settings', async () => {
    expect(await getProfile(db)).toBeNull();
    expect(await getSettings(db)).toEqual({
      heightUnit: 'cm',
      weightUnit: 'kg',
      bmiStandard: 'indian',
      lossPace: 0.5,
      proteinPerKg: null,
      fibrePer1000: null,
      stepGoal: 7000,
      waterGoalMl: 2000,
      streetMap: true,
      quietFrom: 1320,
      quietTo: 420,
      cardBackground: true,
      cardSticker: 'runner',
      cycleDiary: false,
      cycleLock: true,
    });
  });

  it('saves and replaces the single profile', async () => {
    await saveProfile(db, profile);
    await saveProfile(db, { ...profile, name: 'New', goal: 'gain' });
    expect(await getProfile(db)).toEqual({ ...profile, name: 'New', goal: 'gain' });
  });

  it('will not store a pace above 0.5 kg a week', async () => {
    const settings = await getSettings(db);
    await expect(
      saveSettings(db, { ...settings, lossPace: 1 as unknown as Settings['lossPace'] }),
    ).rejects.toThrow(/CHECK/);
  });
});

describe('weight log', () => {
  it('keeps one entry per day, newest first', async () => {
    await saveWeight(db, { day: '2026-12-30', kg: 80 }, 1);
    await saveWeight(db, { day: '2026-12-31', kg: 79.5 }, 2);
    await saveWeight(db, { day: '2026-12-31', kg: 79.2 }, 3);
    expect(await getWeights(db)).toEqual([
      { day: '2026-12-31', kg: 79.2 },
      { day: '2026-12-30', kg: 80 },
    ]);
  });

  it('deletes a day', async () => {
    await saveWeight(db, { day: '2026-12-31', kg: 80 }, 1);
    await deleteWeight(db, '2026-12-31');
    expect(await getWeights(db)).toEqual([]);
  });
});

describe('onboarding', () => {
  it('saves everything or nothing', async () => {
    const settings = await getSettings(db);
    await expect(
      saveOnboarding(db, profile, settings, { day: '2026-12-31', kg: -5 }, 1),
    ).rejects.toThrow(/CHECK/);
    expect(await getProfile(db)).toBeNull();

    await saveOnboarding(db, profile, settings, { day: '2026-12-31', kg: 60 }, 1);
    expect(await getProfile(db)).toEqual(profile);
    expect(await getWeights(db)).toHaveLength(1);
  });
});
