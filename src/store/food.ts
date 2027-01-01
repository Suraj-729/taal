import { useEffect } from 'react';
import { create } from 'zustand';

import { FOODS } from '@/data/foods';
import { getDb } from '@/db/client';
import * as queries from '@/db/foodQueries';
import type { LoggedFood, RecentFood } from '@/db/types';
import { localDay } from '@/logic/dates';
import { portionNutrients, type Food, type Portion } from '@/logic/food';

const RECENTS = 12;
const BUILT_IN: ReadonlyMap<string, Food> = new Map(FOODS.map((food) => [food.key, food]));

/** Where on the screen a food was tapped, so its card can fly from there. */
export interface Spot {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Something just logged that hasn't landed in the calorie total on screen yet. */
export interface Arrival {
  /** The log entry's id. */
  id: number;
  food: string;
  name: string;
  kcal: number;
  from?: Spot;
}

interface FoodState {
  day: string;
  status: 'loading' | 'ready' | 'error';
  /** Today's food, newest first. */
  entries: readonly LoggedFood[];
  recents: readonly RecentFood[];
  /** Keys, latest first. */
  favourites: readonly string[];
  mine: readonly Food[];
  arrivals: readonly Arrival[];
  refresh: () => Promise<void>;
  add: (food: Food, portion: Portion, from?: Spot) => Promise<number>;
  /** Logs a whole plate at once: all of it or nothing. */
  addAll: (items: readonly { food: Food; portion: Portion }[]) => Promise<void>;
  change: (id: number, food: Food, portion: Portion) => Promise<void>;
  remove: (id: number) => Promise<void>;
  setFavourite: (key: string, on: boolean) => Promise<void>;
  saveMine: (food: queries.MyFood, key?: string) => Promise<string>;
  deleteMine: (key: string) => Promise<void>;
  /** These have reached the total. */
  land: (ids: readonly number[]) => void;
  reset: () => void;
}

const empty = () => ({
  day: localDay(new Date()),
  status: 'loading' as const,
  entries: [],
  recents: [],
  favourites: [],
  mine: [],
  arrivals: [],
});

export const useFood = create<FoodState>()((set, get) => {
  /** Reads everything back from the database, the single source of truth. */
  const reload = async () => {
    const db = await getDb();
    const day = localDay(new Date());
    const [entries, recents, favourites, mine] = await Promise.all([
      queries.getDayFood(db, day),
      queries.getRecentFoods(db, RECENTS),
      queries.getFavourites(db),
      queries.getMyFoods(db),
    ]);
    set({ day, status: 'ready', entries, recents, favourites, mine });
  };

  return {
    ...empty(),

    refresh: async () => {
      try {
        await reload();
      } catch (error) {
        console.error('Could not read food', error);
        set({ status: 'error' });
      }
    },

    add: async (food, portion, from) => {
      const now = new Date();
      const nutrients = portionNutrients(food.per100, portion);
      const entry = { food, portion, nutrients };
      const id = await queries.addFood(await getDb(), localDay(now), entry, now.getTime());
      // Announced before the reload, so the total on screen can hold it back until its card lands.
      set({ arrivals: [...get().arrivals, { id, food: food.key, name: food.name, kcal: nutrients.kcal, from }] });
      await reload();
      return id;
    },

    addAll: async (items) => {
      const db = await getDb();
      const now = new Date();
      const arrived: Arrival[] = [];
      await db.withTransactionAsync(async () => {
        for (const { food, portion } of items) {
          const nutrients = portionNutrients(food.per100, portion);
          const id = await queries.addFood(db, localDay(now), { food, portion, nutrients }, now.getTime());
          arrived.push({ id, food: food.key, name: food.name, kcal: nutrients.kcal });
        }
      });
      set({ arrivals: [...get().arrivals, ...arrived] });
      await reload();
    },

    change: async (id, food, portion) => {
      const nutrients = portionNutrients(food.per100, portion);
      await queries.changeFood(await getDb(), id, { food, portion, nutrients });
      await reload();
    },

    remove: async (id) => {
      await queries.removeFood(await getDb(), id);
      get().land([id]);
      await reload();
    },

    setFavourite: async (key, on) => {
      await queries.setFavourite(await getDb(), key, on, Date.now());
      await reload();
    },

    saveMine: async (food, key) => {
      const saved = await queries.saveMyFood(await getDb(), food, key);
      await reload();
      return saved;
    },

    deleteMine: async (key) => {
      await queries.deleteMyFood(await getDb(), key);
      await reload();
    },

    land: (ids) => set({ arrivals: get().arrivals.filter(({ id }) => !ids.includes(id)) }),

    reset: () => set(empty()),
  };
});

/** For screens that can open before the Food tab has read anything. */
export function useFoodLoaded(): FoodState['status'] {
  const status = useFood((state) => state.status);
  const refresh = useFood((state) => state.refresh);
  useEffect(() => {
    if (status === 'loading') void refresh();
  }, [status, refresh]);
  return status;
}

/** A food by its key, built in or your own. Undefined once it has been deleted. */
export const findFood = (key: string, mine: readonly Food[]): Food | undefined =>
  BUILT_IN.get(key) ?? mine.find((food) => food.key === key);
