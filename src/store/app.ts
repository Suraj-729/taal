import { create } from 'zustand';

import { eraseDatabase, getDb } from '@/db/client';
import * as queries from '@/db/queries';
import type { Profile, Settings, WeightEntry } from '@/db/types';
import { localDay } from '@/logic/dates';
import { STEP_GOAL, WATER_GOAL_ML } from '@/logic/goals';
import { QUIET_HOURS } from '@/logic/reminders';

export type NewProfile = Omit<Profile, 'ageWhenSet' | 'ageSetOn'> & { age: number };
export type ProfilePatch = Partial<NewProfile>;

interface AppState {
  status: 'loading' | 'ready' | 'error';
  /** Null until onboarding is finished. */
  profile: Profile | null;
  settings: Settings;
  /** Newest first. */
  weights: WeightEntry[];
  load: () => Promise<void>;
  finishOnboarding: (
    profile: NewProfile,
    kg: number,
    units: Pick<Settings, 'heightUnit' | 'weightUnit'>,
  ) => Promise<void>;
  updateProfile: (patch: ProfilePatch) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  logWeight: (kg: number) => Promise<void>;
  removeWeight: (day: string) => Promise<void>;
  deleteEverything: () => Promise<void>;
}

const DEFAULT_SETTINGS: Settings = {
  heightUnit: 'cm',
  weightUnit: 'kg',
  bmiStandard: 'indian',
  lossPace: 0.5,
  proteinPerKg: null,
  fibrePer1000: null,
  stepGoal: STEP_GOAL.default,
  waterGoalMl: WATER_GOAL_ML.default,
  streetMap: true,
  quietFrom: QUIET_HOURS.from,
  quietTo: QUIET_HOURS.to,
  cardBackground: true,
  cardSticker: 'runner',
  cycleDiary: false,
  cycleLock: true,
};

function toProfile({ age, ...rest }: NewProfile): Profile {
  return { ...rest, ageWhenSet: age, ageSetOn: localDay(new Date()) };
}

/** Every change is written to SQLite first. State only moves once the write succeeds. */
export const useApp = create<AppState>()((set, get) => ({
  status: 'loading',
  profile: null,
  settings: DEFAULT_SETTINGS,
  weights: [],

  load: async () => {
    set({ status: 'loading' });
    try {
      const db = await getDb();
      const [profile, settings, weights] = await Promise.all([
        queries.getProfile(db),
        queries.getSettings(db),
        queries.getWeights(db),
      ]);
      set({ status: 'ready', profile, settings, weights });
    } catch (error) {
      console.error('Could not open the database', error);
      set({ status: 'error' });
    }
  },

  finishOnboarding: async (input, kg, units) => {
    const db = await getDb();
    const profile = toProfile(input);
    const settings = { ...get().settings, ...units };
    const entry = { day: localDay(new Date()), kg };
    await queries.saveOnboarding(db, profile, settings, entry, Date.now());
    set({ profile, settings, weights: await queries.getWeights(db) });
  },

  updateProfile: async ({ age, ...patch }) => {
    const current = get().profile;
    if (!current) throw new Error('No profile to update');
    const next: Profile = {
      ...current,
      ...patch,
      ...(age === undefined ? {} : { ageWhenSet: age, ageSetOn: localDay(new Date()) }),
    };
    await queries.saveProfile(await getDb(), next);
    set({ profile: next });
  },

  updateSettings: async (patch) => {
    const next = { ...get().settings, ...patch };
    await queries.saveSettings(await getDb(), next);
    set({ settings: next });
  },

  logWeight: async (kg) => {
    const db = await getDb();
    await queries.saveWeight(db, { day: localDay(new Date()), kg }, Date.now());
    set({ weights: await queries.getWeights(db) });
  },

  removeWeight: async (day) => {
    const db = await getDb();
    await queries.deleteWeight(db, day);
    set({ weights: await queries.getWeights(db) });
  },

  deleteEverything: async () => {
    await eraseDatabase();
    set({ profile: null, settings: DEFAULT_SETTINGS, weights: [] });
    await get().load();
  },
}));
