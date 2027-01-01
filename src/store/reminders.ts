import { AppState } from 'react-native';
import { create } from 'zustand';

import { getDb } from '@/db/client';
import * as queries from '@/db/reminderQueries';
import { localDay, startOfDay } from '@/logic/dates';
import { addUp } from '@/logic/food';
import { countsForStreak } from '@/logic/goals';
import { lunchAskAt } from '@/logic/meal';
import { makePlan } from '@/logic/plan';
import {
  isDone,
  planReminders,
  REMINDER_DEFAULTS,
  REMINDERS,
  type PlannedReminder,
  type Reminder,
  type ReminderSetting,
  type ReminderSettings,
  type TodayFacts,
} from '@/logic/reminders';
import { getPermission } from '@/services/permissions';
import {
  cancelReminders,
  clearShownReminders,
  reminderId,
  removeReminder,
  scheduleReminder,
} from '@/services/reminders';

import { useApp } from './app';
import { useDay } from './day';
import { useFood } from './food';
import { useMeals } from './meals';

interface RemindersState {
  loaded: boolean;
  settings: ReminderSettings;
  load: () => Promise<void>;
  change: (kind: Reminder, patch: Partial<ReminderSetting>) => Promise<void>;
}

export const useReminders = create<RemindersState>()((set, get) => ({
  loaded: false,
  settings: REMINDER_DEFAULTS,

  load: async () => {
    try {
      set({ settings: await queries.getReminders(await getDb()), loaded: true });
    } catch (error) {
      console.error('Could not read reminders', error);
    }
  },

  change: async (kind, patch) => {
    const next = { ...get().settings[kind], ...patch };
    await queries.saveReminder(await getDb(), kind, next);
    set({ settings: { ...get().settings, [kind]: next } });
  },
}));

/** Today as reminders see it. Null until everything has been read. */
export function todayFacts(now: Date): TodayFacts | null {
  const { status, profile, settings, weights } = useApp.getState();
  const day = useDay.getState();
  const food = useFood.getState();
  const kg = weights[0]?.kg;
  const today = localDay(now);
  if (status !== 'ready' || !profile || kg === undefined) return null;
  if (!day.loaded || day.day !== today || food.status !== 'ready' || food.day !== today) return null;

  const { targets } = makePlan({ profile, settings, kg, steps: day.steps, runs: day.runs, now });
  const eaten = addUp(food.entries.map((entry) => entry.nutrients));
  return {
    foodLogged: food.entries.length > 0,
    lunchAskAt: lunchAskAt(useMeals.getState().meals, today),
    proteinLeftG: targets.proteinG - eaten.protein,
    waterLeftMl: settings.waterGoalMl - day.waterMl,
    steps: day.stepStatus === 'ready' ? day.steps : null,
    stepGoal: settings.stepGoal,
    streak: day.streak,
    dayCounted: countsForStreak(day, settings),
  };
}

/** What the phone has been told so far, by id. Null until this run of the app has told it anything. */
let told: Map<string, PlannedReminder> | null = null;
const finished = new Set<string>();

async function forgetAll(): Promise<void> {
  if (told?.size === 0) return;
  await cancelReminders();
  told = new Map();
}

/** Brings the phone's list in line with the plan, touching only what changed. */
async function update(): Promise<void> {
  const { status, profile, settings, weights } = useApp.getState();
  if (status !== 'ready') return;
  if (!profile || !weights[0]) {
    // Not set up yet, or everything was just deleted. Nothing about the old data may stay on show.
    if (told?.size !== 0) await clearShownReminders();
    return forgetAll();
  }
  if (!useReminders.getState().loaded) return;
  if ((await getPermission('notifications')) !== 'granted') return forgetAll();

  const now = new Date();
  const day = localDay(now);
  const today = todayFacts(now);
  if (!today) return;

  const db = await getDb();
  const dayStart = startOfDay(day).getTime();
  const plan = planReminders({
    now,
    day,
    settings: useReminders.getState().settings,
    quiet: { from: settings.quietFrom, to: settings.quietTo },
    sentToday: await queries.getSentReminders(db, dayStart, now.getTime()),
    today,
    diet: profile.diet,
  });
  const next = new Map(plan.map((reminder) => [reminderId(reminder), reminder]));
  const before = told;
  const same = (id: string, { at, title, body }: PlannedReminder) => {
    const old = before?.get(id);
    return old !== undefined && old.at === at && old.title === title && old.body === body;
  };

  // A plan from an earlier run of the app may still be waiting in the phone.
  if (!before) await cancelReminders();
  const gone = [...(before?.values() ?? [])].filter(
    (reminder) => reminder.at > now.getTime() && !next.has(reminderId(reminder)),
  );
  const changed = plan.filter((reminder) => !same(reminderId(reminder), reminder));
  if (!before || gone.length > 0 || changed.length > 0) {
    await queries.saveReminderPlan(db, plan, dayStart, now.getTime());
    for (const reminder of gone) await removeReminder(reminderId(reminder));
    for (const reminder of changed) await scheduleReminder(reminder);
    told = next;
  }

  // "3 glasses to go" has no place in the list once the last glass is logged.
  for (const kind of REMINDERS) {
    const id = reminderId({ kind, day });
    if (!isDone(kind, today)) finished.delete(id);
    else if (!finished.has(id)) {
      finished.add(id);
      await removeReminder(id);
    }
  }
}

let running: Promise<void> | null = null;
let again = false;

/** Changes come in bursts. One update runs at a time, and the last change always gets its turn. */
export function refreshReminders(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      try {
        await update();
      } catch (error) {
        told = null; // start over with the next change
        console.warn('Could not update reminders', error);
      }
    } while (again);
    running = null;
  })();
  return running;
}

/** Follows everything reminders depend on, outside React, for as long as the app runs. */
export function startReminders(): () => void {
  const check = () => void refreshReminders();
  const stops = [
    useApp.subscribe((state, before) => {
      // The database is new after everything was deleted, so its reminders are too.
      if (state.status === 'ready' && before.status !== 'ready') void useReminders.getState().load();
      check();
    }),
    useDay.subscribe(check),
    useFood.subscribe(check),
    useMeals.subscribe(check),
    useReminders.subscribe(check),
  ];
  // The permission can change in the phone's settings while the app is away.
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') check();
  });
  if (useApp.getState().status === 'ready') void useReminders.getState().load();
  return () => {
    stops.forEach((stop) => stop());
    subscription.remove();
  };
}
