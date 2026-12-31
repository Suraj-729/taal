import type { StepSource , Db } from '@/db/types';
import {
  addCountedSteps,
  getCounterReading,
  getLastStepsDay,
  saveStepTotals,
} from '@/db/dayQueries';
import { daysBetween, localDay } from '@/logic/dates';
import { stepsSinceLastReading } from '@/logic/stepCounter';

import TaalSteps from '../../modules/taal-steps';

/** Health Connect lets an app read back 30 days from when it was first allowed. */
const MAX_HISTORY_DAYS = 30;

/** Null when this phone has no way to count steps. */
export function getStepSource(): StepSource | null {
  const source = TaalSteps?.getSource() ?? 'none';
  return source === 'none' ? null : source;
}

async function syncHealthConnect(db: Db, now: Date): Promise<void> {
  if (!TaalSteps) return;
  const today = localDay(now);
  const last = await getLastStepsDay(db, 'healthConnect');
  // Yesterday is read again because its last steps can arrive after midnight.
  const days = last ? daysBetween(last, today) + 2 : MAX_HISTORY_DAYS;
  const totals = await TaalSteps.readDailySteps(Math.min(MAX_HISTORY_DAYS, Math.max(2, days)));
  await saveStepTotals(db, totals, now.getTime());
}

async function syncSensor(db: Db, now: Date): Promise<void> {
  const counter = await TaalSteps?.readStepCounter();
  if (!counter) return; // the sensor stayed quiet: keep what we have and try again later
  const reading = { ...counter, readAt: now.getTime() };
  const previous = await getCounterReading(db);
  await addCountedSteps(db, stepsSinceLastReading(previous, reading), reading);
}

/** Copies new steps from the phone into the app's own database. */
export async function syncSteps(db: Db, source: StepSource, now: Date): Promise<void> {
  await (source === 'healthConnect' ? syncHealthConnect(db, now) : syncSensor(db, now));
}
