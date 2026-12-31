import * as Haptics from 'expo-haptics';
import { create } from 'zustand';

import { getDb } from '@/db/client';
import * as queries from '@/db/runQueries';
import type { OpenRun } from '@/db/types';
import { localDay } from '@/logic/dates';
import { recordedKcal, stepsDuringRun } from '@/logic/energy';
import { routeSketch } from '@/logic/route';
import {
  fastestKmMs,
  formatDuration,
  formatKm,
  GPS_RULES,
  movingMs,
  pauseTrack,
  restoreTrack,
  resumeTrack,
  startTrack,
  takeFix,
  type Fix,
  type RunPoint,
  type Track,
} from '@/logic/run';
import { startGps, stopGps, updateNotice } from '@/services/gps';

import { useApp } from './app';
import { useDay } from './day';

export const COUNTDOWN_MS = 3000;
/** A reading this fresh, taken while counting down, can be the first point of the run. */
const FRESH_MS = 3000;
const NOTICE_EVERY_MS = 15_000;

/**
 * idle: nothing going on. locating: GPS is on, waiting for a good reading. countdown: 3-2-1.
 * running: recording, or paused. finishing: working out the totals.
 */
export type RunPhase = 'idle' | 'locating' | 'countdown' | 'running' | 'finishing';

/** A run cut short by a crash, a dead battery or the phone closing the app. */
export interface InterruptedRun extends OpenRun {
  points: RunPoint[];
}

interface RunState {
  phase: RunPhase;
  track: Track | null;
  points: readonly RunPoint[];
  /** Latest usable position, counted or not. */
  here: Fix | null;
  /** When the countdown ends. */
  goAt: number | null;
  /** True while points can't be written. They are kept in memory and tried again. */
  saveFailed: boolean;
  /** Set when the phone reports that GPS stopped working. */
  gpsFailed: boolean;
  interrupted: InterruptedRun | null;

  /** Turns GPS on and starts looking for a position. */
  prepare: () => Promise<void>;
  /** Begins the countdown without waiting for a good reading. */
  skipWait: () => void;
  /** Starts recording if the countdown is over. Safe to call as often as you like. */
  goIfDue: () => void;
  cancel: () => Promise<void>;
  pause: () => void;
  resume: () => void;
  /** Saves the run and gives back its id. If saving fails the run stays open, paused. */
  finish: () => Promise<number>;
  discard: () => Promise<void>;

  /** Looks for a run that was cut short. Call when the app opens. */
  checkInterrupted: () => Promise<void>;
  continueInterrupted: () => Promise<void>;
  finishInterrupted: () => Promise<number | null>;
  deleteInterrupted: () => Promise<void>;
  /** Drops everything in memory, for when all data is about to be erased. */
  abandon: () => Promise<void>;
}

const nothing = () => ({
  phase: 'idle' as RunPhase,
  track: null,
  points: [],
  here: null,
  goAt: null,
  saveFailed: false,
  gpsFailed: false,
});

const log = (what: string) => (error: unknown) => console.warn(what, error);

async function totalsOf(
  track: Track,
  points: readonly RunPoint[],
  endedAt: number,
  stepsAtStart: number | null,
): Promise<queries.RunTotals> {
  const { profile, weights } = useApp.getState();
  if (!profile || !weights[0]) throw new Error('A run needs a profile and a weight');
  const distanceM = track.last?.distanceM ?? 0;
  const runM = track.last?.runM ?? 0;
  const walkM = distanceM - runM;

  let measured: number | null = null;
  if (stepsAtStart !== null) {
    await useDay.getState().refresh();
    const { day, steps, stepStatus } = useDay.getState();
    if (stepStatus === 'ready' && day === localDay(new Date(track.startedAt))) {
      measured = Math.max(0, steps - stepsAtStart);
    }
  }
  return {
    endedAt,
    distanceM,
    runM,
    movingMs: movingMs(track, endedAt),
    longestGapMs: track.longestGapMs,
    kcal: recordedKcal(weights[0].kg, runM, walkM),
    steps: stepsDuringRun({ runM, walkM, heightCm: profile.heightCm, sex: profile.sex, measured }),
    fastestKmMs: fastestKmMs(points),
    sketch: routeSketch(points),
  };
}

/**
 * The run in progress. It lives outside React because GPS readings keep arriving while the
 * screen is locked. Nothing here may wait on a timer: Android stops those in the background.
 */
export const useRun = create<RunState>()((set, get) => {
  let runId: number | null = null;
  let stepsAtStart: number | null = null;
  let unsaved: RunPoint[] = [];
  let saving: Promise<void> = Promise.resolve();
  let noticeAt = 0;

  const forget = () => {
    runId = null;
    stepsAtStart = null;
    unsaved = [];
    noticeAt = 0;
    set(nothing());
  };

  const flush = async () => {
    const { track } = get();
    if (!track) return;
    const db = await getDb();
    runId ??= await queries.createRun(db, localDay(new Date(track.startedAt)), track.startedAt);
    for (let next = unsaved[0]; next; next = unsaved[0]) {
      await queries.savePoint(db, runId, next);
      unsaved.shift();
    }
    if (get().saveFailed) set({ saveFailed: false });
  };

  /** Writes happen one after another. A failed one is tried again with the next point. */
  const save = (): Promise<void> => {
    const attempt = saving.then(flush);
    saving = attempt.catch((error: unknown) => {
      console.error('Could not save the run', error);
      set({ saveFailed: true });
    });
    return attempt;
  };

  const notify = (track: Track, now: number) => {
    if (now - noticeAt < NOTICE_EVERY_MS) return;
    noticeAt = now;
    const text = `${formatKm(track.last?.distanceM ?? 0)} km in ${formatDuration(movingMs(track, now))}`;
    updateNotice(track.pause ? `Paused at ${text}` : text).catch(log('Could not update the notice'));
  };

  const take = (fix: Fix) => {
    const { track, points } = get();
    if (!track) return;
    const taken = takeFix(track, fix);
    const { point } = taken;
    set({ track: taken.track, ...(point && { points: [...points, point] }) });
    if (point) {
      unsaved.push(point);
      save().catch(() => {}); // already reported by save()
      const kmBefore = Math.floor((track.last?.distanceM ?? 0) / 1000);
      if (Math.floor(point.distanceM / 1000) > kmBefore) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }
    notify(taken.track, fix.at);
  };

  const rememberSteps = async () => {
    await useDay.getState().refresh();
    const { steps, stepStatus } = useDay.getState();
    if (stepStatus !== 'ready' || get().phase !== 'running') return;
    stepsAtStart = steps;
    await save();
    if (runId !== null) await queries.saveStepsAtStart(await getDb(), runId, steps);
  };

  const go = (now: number) => {
    const { here } = get();
    set({ ...nothing(), phase: 'running', track: startTrack(now), here });
    save().catch(() => {});
    if (here && now - here.at < FRESH_MS) take({ ...here, at: now });
    rememberSteps().catch(log('Could not read steps at the start'));
  };

  const onFix = (fix: Fix) => {
    const usable = fix.accuracy !== null && fix.accuracy <= GPS_RULES.maxAccuracyM;
    if (usable) set({ here: fix, gpsFailed: false });
    const { phase } = get();
    if (phase === 'locating' && usable) get().skipWait();
    else if (phase === 'countdown') get().goIfDue(); // the phone may be locked, with no timer running
    else if (phase === 'running') take(fix);
  };

  const listen = (text: string) =>
    startGps(text, onFix, (message) => {
      console.warn('GPS stopped', message);
      set({ gpsFailed: true });
    });

  return {
    ...nothing(),
    interrupted: null,

    prepare: async () => {
      if (get().phase !== 'idle') return;
      set({ ...nothing(), phase: 'locating' });
      try {
        await listen('Finding you');
      } catch (error) {
        forget();
        await stopGps().catch(log('Could not stop GPS'));
        throw error;
      }
      if (get().phase === 'idle') await stopGps(); // cancelled while GPS was starting
    },

    skipWait: () => {
      if (get().phase === 'locating') set({ phase: 'countdown', goAt: Date.now() + COUNTDOWN_MS });
    },

    goIfDue: () => {
      const { phase, goAt } = get();
      const now = Date.now();
      if (phase === 'countdown' && goAt !== null && now >= goAt) go(now);
    },

    cancel: async () => {
      if (get().phase !== 'locating' && get().phase !== 'countdown') return;
      forget();
      await stopGps();
    },

    pause: () => {
      const { track, phase } = get();
      if (!track || phase !== 'running') return;
      const now = Date.now();
      const paused = pauseTrack(track, now);
      set({ track: paused });
      noticeAt = 0;
      notify(paused, now);
    },

    resume: () => {
      const { track, phase } = get();
      if (!track || phase !== 'running') return;
      const now = Date.now();
      const resumed = resumeTrack(track, now);
      set({ track: resumed });
      noticeAt = 0;
      notify(resumed, now);
    },

    finish: async () => {
      get().pause();
      const { track, points } = get();
      if (!track) throw new Error('There is no run to finish');
      set({ phase: 'finishing' });
      try {
        await save();
        const id = runId;
        if (id === null) throw new Error('The run was never saved');
        const totals = await totalsOf(track, points, Date.now(), stepsAtStart);
        await queries.finishRun(await getDb(), id, totals);
        forget();
        await stopGps().catch(log('Could not stop GPS'));
        useDay.getState().refresh().catch(log('Could not refresh today'));
        return id;
      } catch (error) {
        if (get().phase === 'finishing') set({ phase: 'running', saveFailed: true });
        throw error;
      }
    },

    discard: async () => {
      get().pause();
      await saving; // let a write that is already under way land first
      if (runId !== null) await queries.deleteRun(await getDb(), runId);
      forget();
      await stopGps();
    },

    checkInterrupted: async () => {
      if (get().phase !== 'idle') return; // this run is alive and well
      // After a crash Android brings the notification back when the app opens. Nothing is recording.
      await stopGps().catch(log('Could not clear an old GPS session'));
      const db = await getDb();
      const open = await queries.getOpenRun(db);
      if (!open || get().phase !== 'idle') return;
      const points = await queries.getPoints(db, open.id);
      // Nothing was recorded before it stopped, so there is nothing to bring back.
      if (points.length === 0) await queries.deleteRun(db, open.id);
      else set({ interrupted: { ...open, points } });
    },

    continueInterrupted: async () => {
      const { interrupted, phase } = get();
      if (!interrupted || phase !== 'idle') return;
      const { id, startedAt, points } = interrupted;
      const track = restoreTrack(startedAt, points.at(-1) ?? null);
      // Steps walked since the interruption don't belong to the run, so go by distance instead.
      runId = id;
      stepsAtStart = null;
      set({ ...nothing(), phase: 'running', track, points });
      try {
        await listen('Carrying on');
      } catch (error) {
        forget();
        throw error;
      }
      set({ interrupted: null });
      get().resume();
    },

    finishInterrupted: async () => {
      const { interrupted } = get();
      if (!interrupted) return null;
      const { id, startedAt, points } = interrupted;
      const last = points.at(-1);
      if (!last) return null;
      const totals = await totalsOf(restoreTrack(startedAt, last), points, last.at, null);
      await queries.finishRun(await getDb(), id, totals);
      set({ interrupted: null });
      useDay.getState().refresh().catch(log('Could not refresh today'));
      return id;
    },

    deleteInterrupted: async () => {
      const { interrupted } = get();
      if (!interrupted) return;
      await queries.deleteRun(await getDb(), interrupted.id);
      set({ interrupted: null });
    },

    abandon: async () => {
      forget();
      set({ interrupted: null });
      await saving;
      await stopGps();
    },
  };
});
