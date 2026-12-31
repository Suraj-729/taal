import { create } from 'zustand';

import { getBadgeDays, getEarnedBadges, markBadgesSeen, saveBadges, type EarnedBadge } from '@/db/badgeQueries';
import { getDb } from '@/db/client';
import { badgeStandings, type BadgeStanding } from '@/logic/badges';
import { localDay } from '@/logic/dates';

import { useApp } from './app';
import { useDay } from './day';
import { useFood } from './food';

interface BadgesState {
  status: 'loading' | 'ready' | 'error';
  standings: readonly BadgeStanding[];
  /** Latest first. */
  earned: readonly EarnedBadge[];
  /** Works out every badge again and saves the new ones. */
  check: () => Promise<void>;
  /** The new ones have been shown. */
  markSeen: () => Promise<void>;
}

export const useBadges = create<BadgesState>()((set, get) => ({
  status: 'loading',
  standings: [],
  earned: [],

  check: async () => {
    try {
      const db = await getDb();
      const { stepGoal, waterGoalMl } = useApp.getState().settings;
      const { day: shown, celebrated } = useDay.getState();
      const today = localDay(new Date());
      const days = (await getBadgeDays(db)).map((day) =>
        // The celebration starts before it is written down.
        celebrated && day.day === shown ? { ...day, allGoals: true } : day,
      );
      const standings = badgeStandings(days, { stepGoal, waterGoalMl }, today);
      const before = new Set((await getEarnedBadges(db)).map(({ id }) => id));
      const reached = standings.flatMap(({ id, day }) => (day !== null && !before.has(id) ? [{ id, day }] : []));
      if (reached.length > 0) await saveBadges(db, reached);
      set({ status: 'ready', standings, earned: await getEarnedBadges(db) });
    } catch (error) {
      console.error('Could not work out badges', error);
      set({ status: 'error' });
    }
  },

  markSeen: async () => {
    if (get().earned.every(({ seen }) => seen)) return;
    set({ earned: get().earned.map((badge) => ({ ...badge, seen: true })) });
    await markBadgesSeen(await getDb());
  },
}));

/** Everything that can earn a badge, short enough to compare. Null until today has been read. */
function moment(): string | null {
  const app = useApp.getState();
  const day = useDay.getState();
  const food = useFood.getState();
  if (app.status !== 'ready' || !app.profile || !day.loaded) return null;
  const { stepGoal, waterGoalMl } = app.settings;
  return [
    app.profile.name,
    day.day,
    day.steps >= stepGoal,
    Math.floor(day.steps / 10_000),
    day.waterMl >= waterGoalMl,
    day.runs.length,
    day.streak,
    day.celebrated,
    food.entries.length > 0,
  ].join();
}

/** Looks for new badges whenever something that could earn one happens, wherever that is. */
export function startBadges(): () => void {
  let last: string | null = null;
  const look = () => {
    const now = moment();
    if (now === last) return;
    last = now;
    if (now === null) useBadges.setState({ status: 'loading', standings: [], earned: [] });
    else void useBadges.getState().check();
  };
  const stops = [useApp.subscribe(look), useDay.subscribe(look), useFood.subscribe(look)];
  look();
  return () => stops.forEach((stop) => stop());
}
