import { useApp } from '../app';
import { useDay } from '../day';
import { useFood } from '../food';
import { startWidget } from '../widget';

const mockSave = jest.fn(async (_day: string) => undefined);
const mockClear = jest.fn(async () => undefined);
jest.mock('../../../modules/taal-steps/widget', () => ({
  __esModule: true,
  default: { save: (day: string) => mockSave(day), clear: () => mockClear() },
}));
jest.mock('@/db/client', () => ({ getDb: jest.fn() }));

const last = () => JSON.parse(mockSave.mock.lastCall?.[0] ?? '{}');
const day = '2026-12-31';
const poha = {
  id: 1,
  food: 'poha',
  name: 'Poha',
  portion: { serving: { name: 'plate', g: 150 }, quantity: 1 },
  nutrients: { kcal: 284, protein: 5.5, carbs: 41, fat: 11, fibre: 2 },
};

it('follows the day, and forgets it when everything is deleted', () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 31, 18, 0) });
  const stop = startWidget();
  expect(mockSave).not.toHaveBeenCalled(); // nothing is loaded yet

  useApp.setState({
    status: 'ready',
    profile: {
      name: 'Test', ageWhenSet: 25, ageSetOn: day, sex: 'male', heightCm: 172, activity: 'runner',
      goal: 'maintain', diet: 'veg',
    },
    weights: [{ day, kg: 68 }],
  });
  useDay.setState({ day, loaded: true, stepStatus: 'loading', steps: 900 });
  useFood.setState({ day, status: 'ready', entries: [] });
  expect(mockSave).not.toHaveBeenCalled(); // steps were not read yet

  useDay.setState({ stepStatus: 'ready', steps: 5000 });
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(last()).toMatchObject({ day, at: Date.now(), today: { steps: 5000, eaten: 0 } });

  useFood.setState({ entries: [poha] });
  expect(last().today).toMatchObject({ eaten: 284, protein: 6 });
  useDay.setState({ waterMl: 250 });
  expect(last().today.glasses).toBe(1);
  expect(mockSave).toHaveBeenCalledTimes(3);

  // The once-a-minute check finds nothing new: no redraw, until the step time gets old.
  jest.advanceTimersByTime(60_000);
  useDay.setState({ steps: 5000 });
  expect(mockSave).toHaveBeenCalledTimes(3);
  jest.advanceTimersByTime(10 * 60_000);
  useDay.setState({ steps: 5000 });
  expect(mockSave).toHaveBeenCalledTimes(4);

  // A failed reading must not make old steps look fresh.
  const readAt = Date.now();
  jest.advanceTimersByTime(20 * 60_000);
  useDay.setState({ stepStatus: 'error' });
  expect(last()).toMatchObject({ at: readAt, today: { steps: 5000 } });

  // Past midnight, yesterday's numbers are never sent as today's.
  const before = mockSave.mock.calls.length;
  jest.setSystemTime(new Date(2027, 0, 1, 0, 1));
  useDay.setState({ waterMl: 500 });
  expect(mockSave).toHaveBeenCalledTimes(before);

  expect(mockClear).not.toHaveBeenCalled();
  useApp.setState({ profile: null, weights: [] });
  useDay.setState({ waterMl: 0 });
  expect(mockClear).toHaveBeenCalledTimes(1);

  stop();
  jest.useRealTimers();
});
