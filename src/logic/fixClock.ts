/** Readings that arrive this late are leftovers from before the GPS was switched on. */
const LEFTOVER_MS = 10_000;
const SURE_AFTER = 3;

/**
 * GPS readings carry satellite time. On a phone whose own clock is wrong the two disagree, and
 * comparing them would throw away a whole run. Leftover readings look the same at first, so the
 * clock is only blamed once several readings in a row agree.
 *
 * Returns the reading's time on the phone's clock, or null for a leftover.
 */
export function createFixClock(): (measuredAt: number, now: number) => number | null {
  let smallestLag = Infinity;
  let seen = 0;
  let newest = -Infinity;
  return (measuredAt, now) => {
    const lag = now - measuredAt;
    if (measuredAt > newest) {
      newest = measuredAt;
      seen += 1;
      if (Math.abs(lag) < Math.abs(smallestLag)) smallestLag = lag;
    }
    if (Math.abs(smallestLag) <= LEFTOVER_MS) return lag > 6 * LEFTOVER_MS ? null : measuredAt;
    return seen >= SURE_AFTER ? measuredAt + smallestLag : null;
  };
}
