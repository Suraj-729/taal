import type { Track } from '@/logic/run';

/** Longer than this without a good reading is worth mentioning. */
export const QUIET_MS = 10_000;

export interface StatusInput {
  track: Track;
  now: number;
  /** When the last good reading came in. */
  heardAt: number | null;
  saveFailed: boolean;
  gpsFailed: boolean;
  locationOn: boolean;
  batterySaver: boolean;
  streets: boolean;
  online: boolean;
}

export interface RunStatus {
  text: string;
  /** A one-tap fix, when there is one. */
  fix?: 'location';
}

/** The one thing worth saying right now, most urgent first. Null when all is well. */
export function runStatus(s: StatusInput): RunStatus | null {
  if (s.saveFailed) return { text: 'New points aren’t saving. Free up some space on your phone.' };
  if (!s.locationOn) return { text: 'Your phone’s location is off.', fix: 'location' };
  if (s.track.pause?.kind === 'manual') return null; // the screen already says so
  const quietFor = s.now - Math.max(s.heardAt ?? 0, s.track.segmentSince);
  if (s.gpsFailed || quietFor > QUIET_MS) {
    return { text: 'Weak GPS. Keep going, the gap gets joined up.' };
  }
  if (s.track.pause) return { text: 'Auto-paused. Just start moving again.' };
  if (s.batterySaver) return { text: 'Battery saver can stop GPS when the screen locks.' };
  if (s.streets && !s.online) return { text: 'No internet for the street map. Your route still records.' };
  return null;
}
