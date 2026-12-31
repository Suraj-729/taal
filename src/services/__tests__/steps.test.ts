import { getDays } from '@/db/dayQueries';
import { migrate } from '@/db/migrations';
import { createTestDb } from '@/db/__tests__/testDb';
import type { Db } from '@/db/types';

import TaalSteps from '../../../modules/taal-steps';
import { syncSteps } from '../steps';

jest.mock('../../../modules/taal-steps', () => ({
  __esModule: true,
  default: { getSource: jest.fn(), readDailySteps: jest.fn(), readStepCounter: jest.fn() },
}));

const phone = jest.mocked(TaalSteps!);
const now = new Date(2026, 11, 31, 12);
let db: Db;
beforeEach(async () => {
  jest.clearAllMocks();
  db = createTestDb();
  await migrate(db);
});

it('reads 30 days the first time, then only what can have changed', async () => {
  phone.readDailySteps.mockResolvedValue([
    { day: '2026-12-30', steps: 5000 },
    { day: '2026-12-31', steps: 800 },
  ]);
  await syncSteps(db, 'healthConnect', now);
  expect(phone.readDailySteps).toHaveBeenLastCalledWith(30);

  phone.readDailySteps.mockResolvedValue([
    { day: '2026-12-30', steps: 5100 },
    { day: '2026-12-31', steps: 950 },
  ]);
  await syncSteps(db, 'healthConnect', now);
  expect(phone.readDailySteps).toHaveBeenLastCalledWith(2);
  expect((await getDays(db)).map((d) => d.steps)).toEqual([950, 5100]);
});

it('catches up after a week away', async () => {
  phone.readDailySteps.mockResolvedValue([{ day: '2026-12-24', steps: 100 }]);
  await syncSteps(db, 'healthConnect', new Date(2026, 11, 24, 12));
  await syncSteps(db, 'healthConnect', now);
  expect(phone.readDailySteps).toHaveBeenLastCalledWith(9);
});

it('keeps the old count when the sensor gives no answer', async () => {
  const bootedAt = new Date(2026, 11, 31, 6).getTime();
  phone.readStepCounter.mockResolvedValueOnce({ total: 700, bootedAt });
  await syncSteps(db, 'sensor', now);
  phone.readStepCounter.mockResolvedValueOnce(null);
  await syncSteps(db, 'sensor', new Date(2026, 11, 31, 13));
  phone.readStepCounter.mockResolvedValueOnce({ total: 1000, bootedAt });
  await syncSteps(db, 'sensor', new Date(2026, 11, 31, 14));
  expect((await getDays(db))[0]?.steps).toBe(1000);
});
