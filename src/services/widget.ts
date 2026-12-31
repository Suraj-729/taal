import { PermissionsAndroid, type Permission } from 'react-native';

import TaalWidget from '../../modules/taal-steps/widget';

import { openPermissionSettings, READ_STEPS } from './permissions';
import { getStepSource } from './steps';

const READ_CLOSED = 'android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND' as Permission;

/** How many Taal widgets are on the home screen. Null where widgets don't exist. */
export const widgetCount = (): number | null => TaalWidget?.count() ?? null;

/** Asks the home screen to add one. False when it has to be done by hand. */
export const placeWidget = (): boolean => TaalWidget?.place() ?? false;

/** Whether the widget may count steps while Taal is closed. Null when this phone can't. */
export async function closedStepsAllowed(): Promise<boolean | null> {
  if (!TaalWidget?.canReadStepsClosed() || getStepSource() !== 'healthConnect') return null;
  const answers = await Promise.all([READ_STEPS, READ_CLOSED].map((p) => PermissionsAndroid.check(p)));
  return answers.every(Boolean);
}

/** Asks for it. After a refusal the phone stops asking, so this opens Health Connect instead. */
export async function allowClosedSteps(): Promise<boolean> {
  const answers = await PermissionsAndroid.requestMultiple([READ_STEPS, READ_CLOSED]);
  const allowed = [READ_STEPS, READ_CLOSED].every(
    (permission) => answers[permission] === PermissionsAndroid.RESULTS.GRANTED,
  );
  if (!allowed) await openPermissionSettings('steps');
  return allowed;
}
