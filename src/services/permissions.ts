import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Pedometer } from 'expo-sensors';
import { Platform } from 'react-native';

export type PermissionId = 'location' | 'steps' | 'notifications';
/** "blocked" means the system won't show its prompt again, so only phone settings can change it. */
export type PermissionState = 'granted' | 'askable' | 'blocked' | 'unavailable';

interface SystemAnswer {
  granted: boolean;
  canAskAgain: boolean;
}

export const REMINDER_CHANNEL = 'reminders';

/** Android 13+ shows no notification prompt until a channel exists. */
async function ensureChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
    name: 'Reminders',
    // eslint-disable-next-line import/namespace -- exported at runtime; the rule misses this enum
    importance: Notifications.AndroidImportance.DEFAULT,
  });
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
    get: Pedometer.getPermissionsAsync,
    request: Pedometer.requestPermissionsAsync,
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
    if (id === 'steps' && !(await Pedometer.isAvailableAsync())) return 'unavailable';
    return toState(await handlers[id][action]());
  } catch (error) {
    console.warn(`Permission "${id}" could not be read`, error);
    return 'unavailable';
  }
}

export const getPermission = (id: PermissionId) => run(id, 'get');
export const requestPermission = (id: PermissionId) => run(id, 'request');
