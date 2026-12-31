import { create } from 'zustand';

import { getDb } from '@/db/client';
import * as queries from '@/db/dayQueries';
import { getDayRuns } from '@/db/runQueries';
import { localDay } from '@/logic/dates';
import { countsForStreak, GLASS_ML, type DayGoals } from '@/logic/goals';
import { streakLength } from '@/logic/streak';
import { getPermission, requestPermission } from '@/services/permissions';
import { getStepSource, syncSteps } from '@/services/steps';

import { useApp } from './app';

/**
 * loading: first look today. ready: counting. off: not allowed yet. blocked: only settings can
 * allow it. none: this phone can't count steps. error: reading failed, older steps still show.
 */
export type StepStatus = 'loading' | 'ready' | 'off' | 'blocked' | 'none' | 'error';

interface DayState {
  day: string;
  stepStatus: StepStatus;
  steps: number;
  waterMl: number;
  /** Today's finished runs. */
  runs: readonly { kcal: number; steps: number }[];
  streak: number;
  celebrated: boolean;
  /** False until the first refresh, so nothing animates from made-up zeros. */
  loaded: boolean;
  refresh: () => Promise<void>;
  allowSteps: () => Promise<void>;
  drinkGlass: () => Promise<void>;
  undoGlass: () => Promise<void>;
  celebrate: () => Promise<void>;
  reset: () => void;
}

const empty = () => ({
  day: localDay(new Date()),
  stepStatus: 'loading' as StepStatus,
  steps: 0,
  waterMl: 0,
  runs: [],
  streak: 0,
  celebrated: false,
  loaded: false,
});

const currentGoals = (): DayGoals => {
  const { stepGoal, waterGoalMl } = useApp.getState().settings;
  return { stepGoal, waterGoalMl };
};

/** Pulls new steps into the database and says how that went. */
async function readSteps(now: Date): Promise<StepStatus> {
  const source = getStepSource();
  if (!source) return 'none';
  const permission = await getPermission('steps');
  if (permission === 'unavailable') return 'error';
  if (permission === 'blocked') return 'blocked';
  if (permission === 'askable') return 'off';
  try {
    await syncSteps(await getDb(), source, now);
    return 'ready';
  } catch (error) {
    console.warn('Could not read steps', error);
    return 'error';
  }
}

export const useDay = create<DayState>()((set, get) => {
  /** Reads today and the streak back from the database, the single source of truth. */
  const reload = async () => {
    const db = await getDb();
    const day = localDay(new Date());
    const goals = currentGoals();
    const [days, celebrated, runs] = await Promise.all([
      queries.getDays(db),
      queries.wasCelebrated(db, day),
      getDayRuns(db, day),
    ]);
    const counted = days
      .filter((d) =>
        countsForStreak(
          d,
          d.day === day || d.stepGoal === null || d.waterGoalMl === null
            ? goals
            : { stepGoal: d.stepGoal, waterGoalMl: d.waterGoalMl },
        ),
      )
      .map((d) => d.day);
    const today = days.find((d) => d.day === day);
    set({
      day,
      steps: today?.steps ?? 0,
      waterMl: today?.waterMl ?? 0,
      runs,
      streak: streakLength(new Set(counted), day),
      // A celebration may have started while this was reading. Never play it twice.
      celebrated: celebrated || (get().celebrated && get().day === day),
      loaded: true,
    });
  };

  let refreshing: Promise<void> | null = null;

  return {
    ...empty(),

    // Opening the app and the once-a-minute check can overlap. They share one run.
    refresh: () => {
      refreshing ??= (async () => {
        try {
          const now = new Date();
          await queries.saveDayGoals(await getDb(), localDay(now), currentGoals());
          await reload(); // show what is stored at once, then look for new steps
          const stepStatus = await readSteps(now);
          await reload();
          set({ stepStatus });
        } catch (error) {
          console.error('Could not refresh today', error);
          set({ stepStatus: 'error', loaded: true });
        } finally {
          refreshing = null;
        }
      })();
      return refreshing;
    },

    allowSteps: async () => {
      const answer = await requestPermission('steps');
      if (answer === 'blocked') set({ stepStatus: 'blocked' });
      else await get().refresh();
    },

    drinkGlass: async () => {
      const now = new Date();
      await queries.addWater(await getDb(), localDay(now), GLASS_ML, now.getTime());
      await reload();
    },

    undoGlass: async () => {
      await queries.removeLastWater(await getDb(), localDay(new Date()));
      await reload();
    },

    celebrate: async () => {
      set({ celebrated: true });
      await queries.markCelebrated(await getDb(), get().day);
    },

    reset: () => set(empty()),
  };
});
