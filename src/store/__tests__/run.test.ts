import { createTestDb } from '@/db/__tests__/testDb';
import { saveStepTotals } from '@/db/dayQueries';
import { migrate } from '@/db/migrations';
import { saveOnboarding, getSettings } from '@/db/queries';
import * as runQueries from '@/db/runQueries';
import type { Db } from '@/db/types';
import { localDay } from '@/logic/dates';
import type { Fix } from '@/logic/run';
import * as gps from '@/services/gps';
import { syncSteps } from '@/services/steps';

import { useApp } from '../app';
import { useDay } from '../day';
import { useRun } from '../run';

let mockDb: Db;
let phoneSteps = 0;
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/services/gps', () => ({
  startGps: jest.fn(),
  stopGps: jest.fn(),
  updateNotice: jest.fn(),
}));
jest.mock('@/services/permissions', () => ({ getPermission: async () => 'granted' }));
jest.mock('@/services/steps', () => ({
  getStepSource: () => 'healthConnect',
  syncSteps: jest.fn(),
}));

const mocked = jest.mocked(gps);
const START = new Date(2026, 11, 31, 6, 30).getTime();
const M = 1 / 111_195;

let sendFix: (fix: Fix) => void;
let gpsProblem: (message: string) => void;
/** Metres north of the start. */
let at = 0;

/** Lets one reading a second arrive while moving north, and waits for the writes. */
async function move(seconds: number, mps: number) {
  for (let i = 0; i < seconds; i++) {
    jest.setSystemTime(Date.now() + 1000);
    at += mps;
    sendFix({ at: Date.now(), lat: 20.46 + at * M, lng: 85.88, accuracy: 5, speed: mps });
    await jest.advanceTimersByTimeAsync(0);
  }
}

async function startRun() {
  await useRun.getState().prepare();
  await move(1, 0); // first good reading: the countdown begins
  await move(3, 0); // no timer runs with the phone locked, so readings carry it over the line
  expect(useRun.getState().phase).toBe('running');
}

/** Everything in memory is gone. Only the database is left. */
const crash = () => useRun.getState().abandon();

beforeEach(async () => {
  jest.useFakeTimers({ now: START, doNotFake: ['nextTick', 'queueMicrotask'] });
  jest.clearAllMocks();
  mocked.startGps.mockImplementation(async (_, onFix, onProblem) => {
    sendFix = onFix;
    gpsProblem = onProblem;
  });
  mocked.stopGps.mockResolvedValue();
  mocked.updateNotice.mockResolvedValue();
  jest.mocked(syncSteps).mockImplementation((db, _, now) =>
    saveStepTotals(db, [{ day: localDay(now), steps: phoneSteps }], now.getTime()),
  );
  at = 0;
  phoneSteps = 3000;
  mockDb = createTestDb();
  await migrate(mockDb);
  await saveOnboarding(
    mockDb,
    {
      name: 'Asha', ageWhenSet: 25, ageSetOn: '2026-12-31', sex: 'female', heightCm: 160,
      activity: 'runner', goal: 'maintain', diet: 'veg',
    },
    await getSettings(mockDb),
    { day: '2026-12-31', kg: 60 },
    START,
  );
  await useApp.getState().load();
  useDay.getState().reset();
  await useRun.getState().abandon();
});
afterEach(() => jest.useRealTimers());

it('records, pauses, finishes and saves a run', async () => {
  await startRun();
  await move(600, 3);
  useRun.getState().pause();
  await move(120, 1); // a stroll to the water tap
  useRun.getState().resume();
  await move(400, 3);
  phoneSteps = 3000 + 2900;

  const id = await useRun.getState().finish();
  const run = (await runQueries.getRun(mockDb, id))!;
  expect(run.distanceM).toBeGreaterThan(2960);
  expect(run.distanceM).toBeLessThan(3010);
  expect(run.movingMs / 1000).toBeCloseTo(1000, -1);
  expect(run.kcal).toBeGreaterThan(170); // 60 kg × 3 km, minus a few metres of warming up
  expect(run.kcal).toBeLessThan(181);
  expect(run.steps).toBe(2900);
  expect(run.sketch).toMatch(/^M/);
  expect(useRun.getState().phase).toBe('idle');
  expect(mocked.stopGps).toHaveBeenCalled();
});

it('counts the run once in today’s totals', async () => {
  await startRun();
  await move(500, 3);
  phoneSteps = 3000 + 1400;
  await useRun.getState().finish();
  await useDay.getState().refresh();
  const { steps, runs } = useDay.getState();
  expect(steps).toBe(4400); // the step goal still sees every step
  expect(steps - runs[0]!.steps).toBe(3000); // only the walk before the run burns walking calories
});

it('saves every point the moment it counts', async () => {
  await startRun();
  await move(30, 3);
  const open = (await runQueries.getOpenRun(mockDb))!;
  expect(await runQueries.getPoints(mockDb, open.id)).toEqual(useRun.getState().points);
});

it('keeps recording when the phone is full and catches up later', async () => {
  await startRun();
  await move(10, 3);
  const full = jest.spyOn(mockDb, 'runAsync').mockRejectedValue(new Error('disk full'));
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  await move(10, 3);
  expect(useRun.getState().saveFailed).toBe(true);
  await expect(useRun.getState().finish()).rejects.toThrow('disk full');
  expect(useRun.getState().phase).toBe('running'); // nothing is thrown away

  full.mockRestore();
  quiet.mockRestore();
  useRun.getState().resume();
  await move(5, 3);
  expect(useRun.getState().saveFailed).toBe(false);
  const open = (await runQueries.getOpenRun(mockDb))!;
  expect(await runQueries.getPoints(mockDb, open.id)).toEqual(useRun.getState().points);
});

describe('after a crash', () => {
  beforeEach(async () => {
    await startRun();
    await move(200, 3);
    await crash();
    jest.setSystemTime(Date.now() + 3_600_000);
    await useRun.getState().checkInterrupted();
  });
  const before = () => useRun.getState().interrupted!.points.at(-1)!;

  it('finds everything up to the last saved point', () => {
    expect(before().distanceM).toBeGreaterThan(590);
  });

  it('can be finished as it was, without the hour in between', async () => {
    const last = before();
    const id = (await useRun.getState().finishInterrupted())!;
    const run = (await runQueries.getRun(mockDb, id))!;
    expect(run).toMatchObject({ distanceM: last.distanceM, movingMs: last.movingMs, endedAt: last.at });
    expect(useRun.getState().interrupted).toBeNull();
  });

  it('can carry on in a new segment', async () => {
    const last = before();
    await useRun.getState().continueInterrupted();
    await move(100, 3);
    const id = await useRun.getState().finish();
    const run = (await runQueries.getRun(mockDb, id))!;
    expect(run.distanceM - last.distanceM).toBeGreaterThan(285);
    expect(run.distanceM - last.distanceM).toBeLessThan(305);
    expect((run.movingMs - last.movingMs) / 1000).toBeCloseTo(100, -1);
    expect((await runQueries.getPoints(mockDb, id)).at(-1)?.segment).toBe(1);
  });

  it('can be deleted', async () => {
    await useRun.getState().deleteInterrupted();
    expect(await runQueries.getOpenRun(mockDb)).toBeNull();
  });
});

it('quietly clears an interrupted run that never got a point', async () => {
  await runQueries.createRun(mockDb, '2026-12-31', START);
  await useRun.getState().checkInterrupted();
  expect(useRun.getState().interrupted).toBeNull();
  expect(await runQueries.getOpenRun(mockDb)).toBeNull();
});

it('can be cancelled before it starts, and leaves nothing behind', async () => {
  await useRun.getState().prepare();
  await move(2, 0);
  await useRun.getState().cancel();
  await move(5, 3);
  expect(useRun.getState().phase).toBe('idle');
  expect(await runQueries.getOpenRun(mockDb)).toBeNull();
  expect(mocked.stopGps).toHaveBeenCalled();
});

it('goes back to the start if GPS refuses', async () => {
  mocked.startGps.mockRejectedValueOnce(new Error('no'));
  await expect(useRun.getState().prepare()).rejects.toThrow('no');
  expect(useRun.getState().phase).toBe('idle');
});

it('says when GPS fails and recovers with the next good reading', async () => {
  const quiet = jest.spyOn(console, 'warn').mockImplementation(() => {});
  await startRun();
  gpsProblem('gone');
  expect(useRun.getState().gpsFailed).toBe(true);
  await move(1, 3);
  expect(useRun.getState().gpsFailed).toBe(false);
  quiet.mockRestore();
});

it('throws a run away completely when asked', async () => {
  await startRun();
  await move(10, 3);
  await useRun.getState().discard();
  expect(await runQueries.getOpenRun(mockDb)).toBeNull();
  expect(await runQueries.getRuns(mockDb, 5)).toEqual([]);
});

it('keeps the notification up to date without spamming it', async () => {
  await startRun();
  await move(61, 3);
  const { calls } = mocked.updateNotice.mock;
  expect(calls.length).toBeGreaterThanOrEqual(4);
  expect(calls.length).toBeLessThanOrEqual(6);
  expect(calls.at(-1)?.[0]).toMatch(/^0\.1\d km in \d:\d\d$/);
  useRun.getState().pause();
  expect(calls.at(-1)?.[0]).toMatch(/^Paused at 0\.18 km/);
});
