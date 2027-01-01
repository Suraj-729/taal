import { useEffect } from 'react';
import { AppState } from 'react-native';
import { create } from 'zustand';

import { getDb } from '@/db/client';
import * as queries from '@/db/diaryQueries';
import { monthOf, tidyDay, type Diary, type DiaryDay } from '@/logic/cycle';
import { daysBetween, shiftDay } from '@/logic/dates';
import { deleteDiaryKey, DiaryLostError, openDiary, sealMonths } from '@/services/diary';
import { askToUnlock, canLock } from '@/services/lock';

import TaalPrivacy from '../../modules/taal-steps/privacy';
import { useApp } from './app';

/** Long enough to answer a message, short enough that a phone left on a table is closed again. */
const AWAY_MS = 60_000;

interface CycleState {
  /**
   * closed: nothing of it is in memory. lost: it is there, but the key on this phone doesn't open
   * it. error: it couldn't be read this time.
   */
  status: 'closed' | 'opening' | 'open' | 'lost' | 'error';
  diary: Diary;
  /** Turns the diary on. False when it should be locked but the fingerprint or PIN wasn't given. */
  turnOn: (lock: boolean) => Promise<boolean>;
  open: () => Promise<void>;
  close: () => void;
  setDay: (day: string, entry: DiaryDay) => Promise<void>;
  /** Writes down a whole period at once. Days that already say how heavy it was keep that. */
  markPeriod: (from: string, to: string) => Promise<void>;
  /** False when it couldn't be changed: no screen lock on the phone, or no fingerprint or PIN given. */
  setLock: (on: boolean) => Promise<boolean>;
  /** Deletes the diary and its key, and turns it off. */
  erase: () => Promise<void>;
}

const REASON = 'Open your private diary';

export const useCycle = create<CycleState>()((set, get) => {
  let visit = 0; // an unlock that finishes after the diary was closed must not open it
  let writing: Promise<void> = Promise.resolve();

  /** One change at a time, each on top of the last. What is on screen moves once it is saved. */
  const write = (change: (diary: Diary) => Record<string, DiaryDay>): Promise<void> => {
    const next = writing.then(async () => {
      const { status, diary } = get();
      if (status !== 'open') throw new Error('The diary is closed');
      const after = change(diary);
      const months = [...new Set([...Object.keys(after), ...Object.keys(diary)])]
        .filter((day) => after[day] !== diary[day])
        .map(monthOf);
      await queries.saveSealedMonths(await getDb(), await sealMonths(after, [...new Set(months)]));
      if (get().status === 'open') set({ diary: after });
    });
    writing = next.catch(() => undefined);
    return next;
  };

  const read = async (mine: number): Promise<void> => {
    try {
      const diary = await openDiary(await queries.getSealedMonths(await getDb()));
      if (mine === visit) set({ status: 'open', diary });
    } catch (error) {
      console.error('Could not open the diary', error instanceof Error ? error.message : error);
      if (mine === visit) set({ status: error instanceof DiaryLostError ? 'lost' : 'error' });
    }
  };

  return {
    status: 'closed',
    diary: {},

    turnOn: async (lock) => {
      if (lock && !((await canLock()) && (await askToUnlock(REASON)))) return false;
      set({ status: 'opening' }); // the screen that opens now must not ask a second time
      await useApp.getState().updateSettings({ cycleDiary: true, cycleLock: lock });
      await read(++visit);
      return true;
    },

    open: async () => {
      const { status } = get();
      if (status === 'open' || status === 'opening') return;
      const mine = ++visit;
      set({ status: 'opening' });
      try {
        if (useApp.getState().settings.cycleLock && !(await askToUnlock(REASON))) {
          if (mine === visit) set({ status: 'closed' });
          return;
        }
      } catch (error) {
        console.error('Could not ask for the lock', error);
        if (mine === visit) set({ status: 'error' });
        return;
      }
      await read(mine);
    },

    close: () => {
      visit++;
      set({ status: 'closed', diary: {} });
    },

    setDay: (day, entry) =>
      write((diary) => {
        const { [day]: _, ...rest } = diary;
        const tidy = tidyDay(entry);
        return tidy ? { ...rest, [day]: tidy } : rest;
      }),

    markPeriod: (from, to) =>
      write((diary) => {
        const after = { ...diary };
        for (let i = 0; i <= daysBetween(from, to); i++) {
          const day = shiftDay(from, i);
          const before = after[day];
          after[day] = { ...before, flow: before?.flow && before.flow !== 'spotting' ? before.flow : 'medium' };
        }
        return after;
      }),

    setLock: async (on) => {
      if (on && !(await canLock())) return false;
      if (!(await askToUnlock(on ? 'Lock your private diary' : 'Take the lock off'))) return false;
      await useApp.getState().updateSettings({ cycleLock: on });
      return true;
    },

    erase: async () => {
      visit++;
      await writing;
      await queries.replaceSealedMonths(await getDb(), []);
      await deleteDiaryKey();
      if (useApp.getState().profile) await useApp.getState().updateSettings({ cycleDiary: false, cycleLock: true });
      set({ status: 'closed', diary: {} });
    },
  };
});

/** The diary in readable form, for a copy the person asked for. Null when it wasn't unlocked. */
export async function diaryForCopy(): Promise<Diary | null> {
  if (useApp.getState().settings.cycleLock && !(await askToUnlock('Put your diary in the copy'))) return null;
  return openDiary(await queries.getSealedMonths(await getDb()));
}

let visitors = 0;

/**
 * For every screen that shows the diary. While one is open, screenshots and the list of recent apps
 * stay blank. When the last one goes, or the phone was put away for a minute, the diary closes.
 */
export function useDiaryScreen(shows: boolean): void {
  useEffect(() => {
    if (!shows) return;
    visitors++;
    const guard = (change?: Promise<void>) =>
      change?.catch((error: unknown) => console.warn('Could not change the screenshot guard', error));
    void guard(TaalPrivacy?.hide());
    let left: number | null = null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') left = Date.now();
      else if (state === 'active') {
        if (left !== null && Date.now() - left > AWAY_MS) useCycle.getState().close();
        left = null;
      }
    });
    return () => {
      subscription.remove();
      visitors--;
      if (visitors > 0) return;
      void guard(TaalPrivacy?.show());
      useCycle.getState().close();
    };
  }, [shows]);
}
