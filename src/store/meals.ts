import { create } from 'zustand';

import { getDb } from '@/db/client';
import * as queries from '@/db/mealQueries';
import { localDay, shiftDay } from '@/logic/dates';
import { groupMeals, type Meal, type MealEntry, type MealNote } from '@/logic/meal';

import { useFood } from './food';

/** Long enough to see a pattern, short enough to follow somebody whose life changes. */
const DAYS_BACK = 90;

interface MealsState {
  loaded: boolean;
  /** Both oldest first. */
  entries: readonly MealEntry[];
  meals: readonly Meal[];
  refresh: () => Promise<void>;
  /** Saves when a meal was eaten, how it left you, or both. */
  note: (meal: Meal, patch: Partial<Omit<MealNote, 'foodId'>>) => Promise<void>;
}

export const useMeals = create<MealsState>()((set) => {
  const reload = async () => {
    const db = await getDb();
    const from = shiftDay(localDay(new Date()), -DAYS_BACK);
    const [entries, notes] = await Promise.all([queries.getMealEntries(db, from), queries.getMealNotes(db, from)]);
    set({ loaded: true, entries, meals: groupMeals(entries, notes) });
  };

  return {
    loaded: false,
    entries: [],
    meals: [],

    refresh: async () => {
      try {
        await reload();
      } catch (error) {
        console.error('Could not read meals', error);
      }
    },

    note: async ({ ids, eatenAt, feeling }, patch) => {
      await queries.saveMealNote(await getDb(), ids, { eatenAt, feeling, ...patch });
      await reload();
    },
  };
});

/** Meals are made of logged food, so they follow it, also when everything is deleted. */
useFood.subscribe((state, before) => {
  if (state.status === 'loading' && before.status !== 'loading') {
    useMeals.setState({ loaded: false, entries: [], meals: [] });
  }
  if (state.status === 'ready' && state.entries !== before.entries) void useMeals.getState().refresh();
});
