import {
  Location,
  LocationAccuracy,
  LocationProfile,
  PositionWatchHandle,
} from 'expo-location/next';
import { Platform } from 'react-native';

import { createFixClock } from '@/logic/fixClock';
import type { Fix } from '@/logic/run';
import { colors } from '@/theme';

/**
 * askable: not allowed yet. blocked: only phone settings can allow it. approximate: allowed, but
 * only to the nearest few km. off: the phone's location switch is off.
 */
export type GpsStatus = 'ready' | 'askable' | 'blocked' | 'approximate' | 'off';

export async function getGpsStatus(): Promise<GpsStatus> {
  const permission = await Location.getForegroundPermissions();
  if (!permission.granted) return permission.canAskAgain ? 'askable' : 'blocked';
  if (permission.accuracy !== LocationAccuracy.FULL) return 'approximate';
  return Location.hasLocationServicesEnabled() ? 'ready' : 'off';
}

/** Also asks for the precise location when only the approximate one was allowed. */
export async function askForGps(): Promise<GpsStatus> {
  await Location.requestForegroundPermissions();
  return getGpsStatus();
}

export const isLocationOn = (): boolean => Location.hasLocationServicesEnabled();

/** Shows the phone's own "turn on location" prompt, without leaving the app. */
export async function turnLocationOn(): Promise<boolean> {
  return Platform.OS === 'android' ? Location.enableLocationServices() : false;
}

const TITLE = 'Taal is recording your run';
const notice = (body: string) => ({
  notificationTitle: TITLE,
  notificationBody: body,
  notificationColor: parseInt(colors.move.slice(1), 16),
});

let watch: PositionWatchHandle | null = null;

async function startSession(body: string): Promise<void> {
  try {
    await Location.ensureBackgroundSessionStarted(notice(body));
  } catch {
    // The last run's service may still be shutting down. That takes a moment, so try once more.
    await new Promise((resolve) => setTimeout(resolve, 600));
    await Location.ensureBackgroundSessionStarted(notice(body));
  }
}

/**
 * Starts GPS with a notification that stays up the whole time. The notification is what lets
 * Android keep this going with the screen locked. Readings come straight to this process
 * instead of through the system's job queue, which may delay or drop them.
 */
export async function startGps(
  body: string,
  onFix: (fix: Fix) => void,
  onProblem: (message: string) => void,
): Promise<void> {
  watch?.dispose();
  watch = null;
  await startSession(body);
  const clock = createFixClock();
  const handle = new PositionWatchHandle(LocationProfile.FITNESS).withInterval(1);
  handle.restart(); // applies the one-second interval. Nothing is listening yet.
  handle.addListener(
    ({ coordinates, horizontalAccuracy, speed, timestamp }) => {
      const at = clock(timestamp, Date.now());
      if (at === null) return;
      onFix({
        at,
        lat: coordinates.latitude,
        lng: coordinates.longitude,
        accuracy: horizontalAccuracy,
        speed,
      });
    },
    (error) => onProblem(error.message),
  );
  watch = handle;
}

/** Changes the text in the notification. Works with the screen locked. */
export async function updateNotice(body: string): Promise<void> {
  if (watch) await Location.ensureBackgroundSessionStarted(notice(body));
}

export async function stopGps(): Promise<void> {
  watch?.dispose();
  watch = null;
  await Location.stopBackgroundSession();
}
