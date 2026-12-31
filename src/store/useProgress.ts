import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getDb } from '@/db/client';
import { getDays } from '@/db/dayQueries';
import { getBestSteps, getDayStats, getFirstDay } from '@/db/progressQueries';
import { fillFastestKm, getRunBests } from '@/db/runQueries';
import type { Run } from '@/db/types';
import { chartDays, type DayStats, type Span } from '@/logic/progress';
import { countedDays, longestStreak } from '@/logic/streak';

import { useApp } from './app';

type Status = 'loading' | 'ready' | 'error';

interface Stats {
  status: Status;
  stats: ReadonlyMap<string, DayStats>;
  /** The first day with anything recorded. */
  firstDay: string | null;
}

/** Everything recorded in one stretch of days and the one before it. Read again on every visit. */
export function useDayStats(today: string, span: Span, back: number) {
  const [state, setState] = useState<Stats>({ status: 'loading', stats: new Map(), firstDay: null });

  const load = useCallback(async () => {
    try {
      const db = await getDb();
      const from = chartDays(today, span, back + 1)[0] ?? today;
      const to = chartDays(today, span, back).at(-1) ?? today;
      const [stats, firstDay] = await Promise.all([getDayStats(db, from, to), getFirstDay(db)]);
      setState({ status: 'ready', stats, firstDay });
    } catch (error) {
      console.error('Could not read progress', error);
      setState((current) => ({ ...current, status: 'error' }));
    }
  }, [today, span, back]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return { ...state, reload: load };
}

export interface Bests {
  longestRun: Run | null;
  fastestKm: Run | null;
  mostSteps: { day: string; steps: number } | null;
  streak: { length: number; until: string } | null;
  /** Bests are only news once there was something to beat. */
  hadRuns: boolean;
  hadSteps: boolean;
}

export function useBests(today: string) {
  const [state, setState] = useState<{ status: Status; bests: Bests | null }>({
    status: 'loading',
    bests: null,
  });

  const load = useCallback(async () => {
    try {
      const db = await getDb();
      await fillFastestKm(db);
      const { stepGoal, waterGoalMl } = useApp.getState().settings;
      const [runs, mostSteps, days] = await Promise.all([getRunBests(db), getBestSteps(db), getDays(db, -1)]);
      setState({
        status: 'ready',
        bests: {
          longestRun: runs.longest,
          fastestKm: runs.fastest,
          mostSteps,
          streak: longestStreak(countedDays(days, { stepGoal, waterGoalMl }, today)),
          hadRuns: runs.runs > 1,
          hadSteps: days.filter(({ steps }) => steps > 0).length > 1,
        },
      });
    } catch (error) {
      console.error('Could not read personal bests', error);
      setState((current) => ({ ...current, status: 'error' }));
    }
  }, [today]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return { ...state, reload: load };
}
