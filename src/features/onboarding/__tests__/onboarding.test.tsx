import { act, render, screen, userEvent } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import Onboarding from '@/app/onboarding';
import { getPermission, requestPermission } from '@/services/permissions';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/store/app', () => ({ useApp: () => jest.fn() }));
jest.mock('@/services/gps', () => ({}));
jest.mock('@/services/permissions', () => ({
  getPermission: jest.fn(),
  requestPermission: jest.fn(),
  openPermissionSettings: jest.fn(),
}));

const read = jest.mocked(getPermission);
const request = jest.mocked(requestPermission);
const press = (name: string | RegExp, role = 'button') =>
  userEvent.press(screen.getByRole(role, { name }));

let comeBack: (state: AppStateStatus) => void;

/** Answers every question, then stops on the steps permission. */
async function openStepsPermission() {
  await render(<Onboarding />);
  await press('Start');
  await userEvent.type(screen.getByLabelText(/name/i), 'Asha');
  await press('Continue'); // name
  await press('Continue'); // age
  await press(/^female/i, 'radio');
  await press('Continue');
  await press('Continue'); // height
  await press('Continue'); // weight
  for (let i = 0; i < 3; i++) {
    // activity, goal, diet: any answer will do
    await userEvent.press(screen.getAllByRole('radio')[1]!);
    await press('Continue');
  }
  await press('Not now'); // location
  expect(screen.getByText('Your phone counts your steps')).toBeOnTheScreen();
}

beforeEach(() => {
  jest.useFakeTimers();
  read.mockResolvedValue('askable');
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    comeBack = listener as typeof comeBack;
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
});
afterEach(() => jest.useRealTimers());

describe('when the phone never answers the steps prompt', () => {
  beforeEach(async () => {
    request.mockReturnValue(new Promise(() => {}));
    await openStepsPermission();
    await press('Allow');
  });

  it('still lets them skip, and the next permission is not stuck', async () => {
    await press('Not now');
    expect(screen.getByText('A nudge, only if you want it')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Allow' })).toBeEnabled();
  });

  it('notices they allowed it when they come back to the app', async () => {
    read.mockResolvedValue('granted');
    await act(async () => comeBack('active'));
    expect(screen.getByText(/You’re set/)).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });
});

it('moves on once, even if the answer comes after they skipped', async () => {
  let answer: (state: 'granted') => void = () => {};
  request.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await openStepsPermission();
  await press('Allow');
  await press('Not now');
  await act(async () => answer('granted'));
  expect(screen.getByText('A nudge, only if you want it')).toBeOnTheScreen();
});
