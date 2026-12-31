import { act, render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import LiveRun from '@/app/run/live';
import { createTestDb } from '@/db/__tests__/testDb';
import { migrate } from '@/db/migrations';
import { getOpenRun, getRuns } from '@/db/runQueries';
import type { Db } from '@/db/types';
import type { Fix } from '@/logic/run';
import { startGps, stopGps } from '@/services/gps';
import { useApp } from '@/store/app';
import { useRun } from '@/store/run';

let mockDb: Db;
jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('@/services/gps', () => ({
  startGps: jest.fn(),
  stopGps: jest.fn(async () => undefined),
  updateNotice: jest.fn(async () => undefined),
  isLocationOn: () => true,
}));
jest.mock('@/services/permissions', () => ({ getPermission: async () => 'askable' }));
jest.mock('@/services/steps', () => ({ getStepSource: () => null }));
jest.mock('@/features/run/LiveMap', () => ({ LiveMap: () => null }));
jest.mock('expo-battery', () => ({ useLowPowerMode: () => false }));
jest.mock('expo-network', () => ({ useNetworkState: () => ({ isInternetReachable: true }) }));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

let sendFix: (fix: Fix) => void;
let north = 0;
const move = (seconds: number, mps: number) =>
  act(async () => {
    for (let i = 0; i < seconds; i++) {
      jest.setSystemTime(Date.now() + 1000);
      north += mps;
      sendFix({ at: Date.now(), lat: 20.46 + north / 111_195, lng: 85.88, accuracy: 5, speed: mps });
      await jest.advanceTimersByTimeAsync(0);
    }
  });

beforeEach(async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask'] });
  jest.clearAllMocks();
  jest.mocked(startGps).mockImplementation(async (_, onFix) => {
    sendFix = onFix;
  });
  mockDb = createTestDb();
  await migrate(mockDb);
  north = 0;
  useApp.setState({
    profile: {
      name: 'Asha', ageWhenSet: 25, ageSetOn: '2026-12-31', sex: 'female', heightCm: 160,
      activity: 'runner', goal: 'maintain', diet: 'veg',
    },
    weights: [{ day: '2026-12-31', kg: 60 }],
  });
  await useRun.getState().abandon();
  await useRun.getState().prepare();
  await render(<LiveRun />);
});
afterEach(() => jest.useRealTimers());

const press = (name: string) => userEvent.press(screen.getByRole('button', { name }));
/** What a screen-reader user does, since they can't hold a button. */
async function holdToFinish(choice: string) {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const choose = (label: string) => alert.mock.calls.at(-1)?.[2]?.find((b) => b.text === label)?.onPress?.();
  await act(async () => {
    screen.getByRole('button', { name: 'Hold to finish' }).props.onAccessibilityAction?.({
      nativeEvent: { actionName: 'activate' },
    });
    choose('Finish');
    if (choice !== 'Finish') choose(choice);
    await jest.advanceTimersByTimeAsync(50);
  });
  alert.mockRestore();
}

it('goes from finding you to a saved run, and opens it', async () => {
  expect(screen.getByText('Finding you')).toBeOnTheScreen();
  await move(1, 0);
  expect(screen.getByLabelText(/Starting in/)).toBeOnTheScreen();
  await move(3, 0);
  await move(120, 3);
  expect(screen.getByLabelText(/0\.3\d kilometres/)).toBeOnTheScreen();

  await press('Pause');
  expect(screen.getByRole('button', { name: 'Resume' })).toBeOnTheScreen();
  await holdToFinish('Finish');

  const [run] = await getRuns(mockDb, 1);
  expect(run?.distanceM).toBeGreaterThan(350);
  expect(router.replace).toHaveBeenCalledWith({
    pathname: '/run/[id]',
    params: { id: run!.id, fresh: '1' },
  });
  expect(router.back).not.toHaveBeenCalled();
});

it('asks before saving a run with hardly any distance', async () => {
  await move(4, 0);
  await move(5, 2);
  await press('Pause');
  await holdToFinish('Delete it');
  expect(await getRuns(mockDb, 1)).toEqual([]);
  expect(await getOpenRun(mockDb)).toBeNull();
  expect(router.back).toHaveBeenCalled();
});

it('can be cancelled while finding you', async () => {
  await press('Cancel');
  expect(stopGps).toHaveBeenCalled();
  expect(router.back).toHaveBeenCalled();
  expect(await getOpenRun(mockDb)).toBeNull();
});

it('lets people look around the app without stopping the run', async () => {
  await move(4, 0);
  await userEvent.press(screen.getByRole('button', { name: /The run keeps going/ }));
  expect(router.back).toHaveBeenCalledTimes(1);
  await move(20, 3);
  expect(useRun.getState().phase).toBe('running');
  expect(useRun.getState().track!.last!.distanceM).toBeGreaterThan(50);
});
