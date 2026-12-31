import { createTestDb } from '@/db/__tests__/testDb';
import { migrate } from '@/db/migrations';
import { getSentReminders } from '@/db/reminderQueries';
import type { Db } from '@/db/types';
import type { PlannedReminder } from '@/logic/reminders';

import { useApp } from '../app';
import { useDay } from '../day';
import { useFood } from '../food';
import { refreshReminders, startReminders, useReminders } from '../reminders';

let mockDb: Db;
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));

let mockAllowed = 'granted';
jest.mock('@/services/permissions', () => ({ getPermission: async () => mockAllowed }));

/** What the phone would hold. */
const mockPhone = new Map<string, PlannedReminder>();
const mockSchedule = jest.fn();
const mockClear = jest.fn();
jest.mock('@/services/reminders', () => ({
  reminderId: ({ kind, day }: PlannedReminder) => `${kind}:${day}`,
  scheduleReminder: async (reminder: PlannedReminder) => {
    mockSchedule(reminder.kind);
    mockPhone.set(`${reminder.kind}:${reminder.day}`, reminder);
  },
  removeReminder: async (id: string) => void mockPhone.delete(id),
  cancelReminders: async () => mockPhone.clear(),
  clearShownReminders: async () => mockClear(),
}));

const day = '2026-12-31';
const ofToday = () => [...mockPhone.values()].filter((r) => r.day === day).map((r) => r.kind).sort();
const poha = {
  id: 1, food: 'poha', name: 'Poha', portion: { serving: { name: 'plate', g: 150 }, quantity: 1 },
  nutrients: { kcal: 284, protein: 5.5, carbs: 41, fat: 11, fibre: 2 },
};
const profile = {
  name: 'Test', ageWhenSet: 25, ageSetOn: day, sex: 'male', heightCm: 172, activity: 'runner', goal: 'maintain', diet: 'veg',
} as const;
const settle = async () => {
  await refreshReminders();
  await refreshReminders();
};

let stop: () => void;
beforeAll(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 31, 9, 0), doNotFake: ['nextTick', 'setImmediate'] });
  mockDb = createTestDb();
  await migrate(mockDb);
  stop = startReminders();
});
afterAll(() => {
  stop();
  jest.useRealTimers();
});

it('follows the day', async () => {
  useDay.setState({ day, loaded: true, stepStatus: 'ready', steps: 2000, streak: 3, waterMl: 0 });
  useFood.setState({ day, status: 'ready', entries: [] });
  await settle();
  expect(mockPhone.size).toBe(0); // no profile yet

  useApp.setState({ status: 'ready', profile, weights: [{ day, kg: 68 }] });
  await useReminders.getState().load();
  await settle();
  expect(ofToday()).toEqual(['meal', 'streak', 'water']);

  // Logging food swaps the meal reminder for the protein one and leaves the others alone.
  mockSchedule.mockClear();
  useFood.setState({ entries: [poha] });
  await settle();
  expect(ofToday()).toEqual(['protein', 'streak', 'water']);
  expect(mockSchedule.mock.calls).toEqual([['protein']]);

  // Nothing new: nothing to tell the phone.
  mockSchedule.mockClear();
  useDay.setState({ steps: 2100 });
  await settle();
  expect(mockSchedule).not.toHaveBeenCalled();
});

it('takes a reminder back when its goal is done, and again when that is undone', async () => {
  useDay.setState({ waterMl: 2000, streak: 4 });
  await settle();
  expect(ofToday()).toEqual(['protein']); // water also keeps the streak
  expect([...mockPhone.keys()]).toContain('streak:2027-01-01');
  useDay.setState({ waterMl: 1750, streak: 3 });
  await settle();
  expect(ofToday()).toEqual(['protein', 'streak', 'water']);
  expect(mockPhone.get(`water:${day}`)?.title).toMatch(/1 glass|Water break/);
});

it('counts what was shown, and never shows it twice', async () => {
  jest.setSystemTime(new Date(2026, 11, 31, 17, 0));
  expect(await getSentReminders(mockDb, new Date(2026, 11, 31).getTime(), Date.now())).toEqual(new Set(['water']));
  await useReminders.getState().change('water', { minute: 20 * 60 });
  await settle();
  // The one from 4:30 may still be in the list of notifications, but no new one is planned.
  expect(mockPhone.get(`water:${day}`)?.at).toBe(new Date(2026, 11, 31, 16, 30).getTime());
  expect(mockPhone.get('water:2027-01-01')?.at).toBe(new Date(2027, 0, 1, 20, 0).getTime());
});

it('goes quiet without permission, and comes back with it', async () => {
  mockAllowed = 'blocked';
  await settle();
  expect(mockPhone.size).toBe(0);
  mockAllowed = 'granted';
  await settle();
  expect(ofToday()).toEqual(['protein', 'streak']);
});

it('forgets everything when all data is deleted', async () => {
  useApp.setState({ profile: null, weights: [] });
  await settle();
  expect(mockPhone.size).toBe(0);
  expect(mockClear).toHaveBeenCalled();
});
