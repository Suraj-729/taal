import { PermissionsAndroid, Platform } from 'react-native';

import TaalSteps from '../../../modules/taal-steps';
import { requestPermission } from '../permissions';

jest.mock('expo-location', () => ({}));
jest.mock('expo-notifications', () => ({}));
jest.mock('expo-sensors', () => ({ Pedometer: {} }));
jest.mock('../../../modules/taal-steps', () => ({
  __esModule: true,
  default: { getSource: jest.fn(() => 'healthConnect'), requestHealthPermission: jest.fn() },
}));

const launcher = jest.mocked(TaalSteps!.requestHealthPermission);
const system = jest.spyOn(PermissionsAndroid, 'request');

function onAndroid(version: number) {
  jest.replaceProperty(Platform, 'OS', 'android');
  Object.defineProperty(Platform, 'Version', { configurable: true, get: () => version });
}

beforeEach(() => {
  launcher.mockReset();
  system.mockReset();
});

describe('asking Health Connect for steps', () => {
  it.each([34, 36])('uses the system prompt on API %i, where the launcher never answers', async (api) => {
    onAndroid(api);
    launcher.mockReturnValue(new Promise(() => {}));
    system.mockResolvedValue('granted');
    await expect(requestPermission('steps')).resolves.toBe('granted');
    expect(system).toHaveBeenCalledWith('android.permission.health.READ_STEPS');
    expect(launcher).not.toHaveBeenCalled();
  });

  it.each(['denied', 'never_ask_again'] as const)('sends people to settings after "%s"', async (answer) => {
    onAndroid(34);
    system.mockResolvedValue(answer);
    await expect(requestPermission('steps')).resolves.toBe('blocked');
  });

  it('keeps the launcher on Android 13, where Health Connect is a separate app', async () => {
    onAndroid(33);
    launcher.mockResolvedValue(true);
    await expect(requestPermission('steps')).resolves.toBe('granted');
    expect(system).not.toHaveBeenCalled();
  });
});
