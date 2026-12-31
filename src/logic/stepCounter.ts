import { localDay, shiftDay, startOfDay } from './dates';

/** One look at the phone's step sensor, which counts up from the last restart. */
export interface CounterReading {
  total: number;
  bootedAt: number;
  readAt: number;
}

/** The clock can be corrected by a little, so two boot times this close are the same boot. */
const SAME_BOOT_MS = 2 * 60_000;

/**
 * Steps to add to each day since the last look. The sensor gives one number for the whole
 * gap, so a gap that crosses midnight is shared out by time. That makes those days estimates.
 */
export function stepsSinceLastReading(
  previous: CounterReading | null,
  current: CounterReading,
): Map<string, number> {
  const today = localDay(new Date(current.readAt));
  const restarted =
    previous !== null &&
    (current.total < previous.total || current.bootedAt - previous.bootedAt > SAME_BOOT_MS);

  let steps: number;
  let from: number;
  if (previous === null) {
    // First look ever: only steps that must have been taken today can be claimed.
    const bootedToday = localDay(new Date(current.bootedAt)) === today;
    steps = bootedToday ? current.total : 0;
    from = current.bootedAt;
  } else if (restarted) {
    steps = current.total;
    from = Math.max(current.bootedAt, previous.readAt);
  } else {
    steps = current.total - previous.total;
    from = previous.readAt;
  }

  const added = new Map<string, number>();
  if (steps <= 0) return added;
  const span = current.readAt - from;
  if (span <= 0 || localDay(new Date(from)) === today) {
    added.set(today, Math.round(steps));
    return added;
  }

  let given = 0;
  for (let day = localDay(new Date(from)); day < today; day = shiftDay(day, 1)) {
    const start = Math.max(from, startOfDay(day).getTime());
    const end = startOfDay(shiftDay(day, 1)).getTime();
    const share = Math.round((steps * (end - start)) / span);
    if (share > 0) added.set(day, share);
    given += share;
  }
  const rest = Math.round(steps) - given;
  if (rest > 0) added.set(today, rest);
  return added;
}
