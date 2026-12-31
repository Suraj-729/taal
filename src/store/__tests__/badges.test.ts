import { createTestDb } from '@/db/__tests__/testDb';
import { addWater, saveDayGoals } from '@/db/dayQueries';
import { migrate } from '@/db/migrations';
import { createRun, deleteRun, finishRun } from '@/db/runQueries';
import type { Db } from '@/db/types';

import { useApp } from '../app';
import { startBadges, useBadges } from '../badges';
import { useDay } from '../day';

let mockDb: Db;
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/services/permissions', () => ({}));

const day = '2026-12-31';
const earned = () => useBadges.getState().earned.map(({ id, seen }) => `${id}${seen ? '' : ' (new)'}`).sort();
const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 31, 18, 0), doNotFake: ['nextTick', 'setImmediate'] });
  mockDb = createTestDb();
  await migrate(mockDb);
});
afterEach(() => jest.useRealTimers());

it('earns a badge once, keeps it, and knows whether it was seen', async () => {
  await saveDayGoals(mockDb, day, { stepGoal: 7000, waterGoalMl: 2000 });
  const stop = startBadges();
  const run = await createRun(mockDb, day, 1);
  await finishRun(mockDb, run, {
    endedAt: 2, distanceM: 5100, runM: 5100, movingMs: 1, longestGapMs: 0, kcal: 1, steps: 1, fastestKmMs: 1, sketch: '',
  });
  useApp.setState({
    status: 'ready',
    profile: {
      name: 'Test', ageWhenSet: 25, ageSetOn: day, sex: 'male', heightCm: 172, activity: 'runner', goal: 'maintain', diet: 'veg',
    },
    weights: [{ day, kg: 68 }],
  });
  useDay.setState({ day, loaded: true, steps: 0, runs: [{ kcal: 1, steps: 1 }] });
  await settle();
  expect(earned()).toEqual(['run-1 (new)', 'run-5k (new)']);

  await useBadges.getState().markSeen();
  await deleteRun(mockDb, run);
  useDay.setState({ runs: [] });
  await settle();
  expect(earned()).toEqual(['run-1', 'run-5k']);

  // The celebration starts a moment before it is saved. The badge doesn't wait for that.
  await addWater(mockDb, day, 2000, 1);
  useDay.setState({ waterMl: 2000, celebrated: true });
  await settle();
  expect(earned()).toEqual(['full-1 (new)', 'run-1', 'run-5k']);
  stop();
});
