import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Pedometer } from 'expo-sensors';
import { Linking, PermissionsAndroid, Platform, type Permission } from 'react-native';

import TaalSteps from '../../modules/taal-steps';

import { getStepSource } from './steps';

export type PermissionId = 'location' | 'steps' | 'notifications';
/** "blocked" means the system won't show its prompt again, so only phone settings can change it. */
export type PermissionState = 'granted' | 'askable' | 'blocked' | 'unavailable';

interface SystemAnswer {
  granted: boolean;
  canAskAgain: boolean;
}

export const REMINDER_CHANNEL = 'reminders';

/** Android 13+ shows no notification prompt until a channel exists. */
export async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
    name: 'Reminders',
    // eslint-disable-next-line import/namespace -- exported at runtime; the rule misses this enum
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

const usesHealthConnect = () => getStepSource() === 'healthConnect';

export const READ_STEPS = 'android.permission.health.READ_STEPS' as Permission;

/**
 * From Android 14, Health Connect is part of the system and its permissions are ordinary runtime
 * permissions. Expo's activity launcher, which our native module uses, never hears the answer to
 * those, so the request would hang. Older versions open a separate app, where the launcher works.
 */
async function askHealthConnect(): Promise<boolean> {
  if (Platform.OS === 'android' && Platform.Version >= 34) {
    return (await PermissionsAndroid.request(READ_STEPS)) === PermissionsAndroid.RESULTS.GRANTED;
  }
  return (await TaalSteps?.requestHealthPermission()) ?? false;
}

const handlers: Record<
  PermissionId,
  { get: () => Promise<SystemAnswer>; request: () => Promise<SystemAnswer> }
> = {
  location: {
    get: Location.getForegroundPermissionsAsync,
    request: Location.requestForegroundPermissionsAsync,
  },
  steps: {
    get: async () =>
      usesHealthConnect()
        ? { granted: (await TaalSteps?.hasHealthPermission()) ?? false, canAskAgain: true }
        : Pedometer.getPermissionsAsync(),
    // Health Connect stops showing its screen after two refusals and doesn't say so. After a
    // refusal we offer its settings page, which always works.
    request: async () =>
      usesHealthConnect()
        ? { granted: await askHealthConnect(), canAskAgain: false }
        : Pedometer.requestPermissionsAsync(),
  },
  notifications: {
    get: Notifications.getPermissionsAsync,
    request: async () => {
      await ensureChannel();
      return Notifications.requestPermissionsAsync();
    },
  },
};

function toState(answer: SystemAnswer): PermissionState {
  if (answer.granted) return 'granted';
  return answer.canAskAgain ? 'askable' : 'blocked';
}

async function run(id: PermissionId, action: 'get' | 'request'): Promise<PermissionState> {
  try {
    if (id === 'steps' && getStepSource() === null) return 'unavailable';
    return toState(await handlers[id][action]());
  } catch (error) {
    console.warn(`Permission "${id}" could not be read`, error);
    return 'unavailable';
  }
}

export const getPermission = (id: PermissionId) => run(id, 'get');
export const requestPermission = (id: PermissionId) => run(id, 'request');

/** Opens the screen where this permission can be changed by hand. */
export async function openPermissionSettings(id: PermissionId): Promise<void> {
  if (id === 'steps' && usesHealthConnect()) TaalSteps?.openHealthConnect();
  else await Linking.openSettings();
}
