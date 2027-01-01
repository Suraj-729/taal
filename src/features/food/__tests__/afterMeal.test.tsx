import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { Feeling, Meal } from '@/logic/meal';
import { REMINDER_DEFAULTS } from '@/logic/reminders';
import { useMeals } from '@/store/meals';
import { useReminders } from '@/store/reminders';

import { AfterMeal } from '../AfterMeal';
import { MealHint } from '../MealHint';
import { mealNames, patternWords } from '../mealWords';

jest.mock('@/db/client', () => ({ getDb: async () => ({}) }));
jest.mock('@/services/permissions', () => ({ getPermission: async () => 'granted', ensureChannel: async () => {} }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const at = (hour: number, minute = 0, day = 1) => new Date(2027, 0, day, hour, minute).getTime();
const meal = (day: number, sugarG: number, feeling: Feeling | null, eatenAt = at(13, 0, day)): Meal => ({
  ids: [day], names: ['Rice', 'Dal', 'Rice', 'Fish', 'Curd'], day: `2027-01-0${day}`,
  loggedAt: eatenAt, lastLoggedAt: eatenAt, eatenAt, sugarG, feeling,
});
const note = jest.fn(async () => {});
const change = jest.fn(async () => {});
const show = (meals: readonly Meal[]) => useMeals.setState({ loaded: true, meals, note });

beforeEach(() => {
  note.mockClear();
  change.mockClear();
  useReminders.setState({ settings: REMINDER_DEFAULTS, change });
});
afterEach(() => jest.useRealTimers());
const clock = (hour: number, minute: number) => jest.useFakeTimers({ now: new Date(2027, 0, 9, hour, minute) });

it('shows the sugar, the size for this body and the time, then takes an answer', async () => {
  clock(13, 40);
  show([meal(9, 52, null)]);
  await render(<AfterMeal kg={65} leanKg={48.87} />);
  screen.getByLabelText('About 52 grams of sugar once digested');
  screen.getByLabelText('Per kg, not counting fat, 1.1 g');
  screen.getByLabelText('Blood sugar is often highest from 1:30 pm to 2:20 pm');
  screen.getByText('Rice, Dal and 2 more');
  await fireEvent.press(screen.getByLabelText('Sleepy'));
  expect(note).toHaveBeenCalledWith(expect.objectContaining({ ids: [9] }), { feeling: 'sleepy' });
  await fireEvent.press(screen.getByLabelText('Change when you ate it'));
  await fireEvent.press(screen.getByLabelText('Lower eaten at'));
  expect(note).toHaveBeenLastCalledWith(expect.anything(), { eatenAt: at(12, 45, 9) });
});

it('waits before it asks, and never shows a number for insulin', async () => {
  clock(13, 10);
  show([meal(9, 52, null)]);
  await render(<AfterMeal kg={65} leanKg={null} />);
  expect(screen.queryByLabelText('Sleepy')).toBeNull();
  screen.getByText('Too early to tell. Come back after 1:30 pm.');
  expect(screen.queryByText(/not counting fat/)).toBeNull();
  await fireEvent.press(screen.getByLabelText('How this works'));
  screen.getByText(/Taal shows no number for them/);
  screen.getByText(/follow your doctor/);
});

it('warns about driving, and asks after lunch only when told to', async () => {
  clock(14, 0);
  show([meal(9, 52, 'sleepy')]);
  await render(<AfterMeal kg={65} leanKg={48} />);
  screen.getByText('Let it pass before you drive.');
  await act(async () => fireEvent.press(screen.getByLabelText('Ask me after lunch')));
  expect(change).toHaveBeenCalledWith('awake', { enabled: true });
});

it('stays away when there is no recent meal', async () => {
  clock(19, 0);
  show([meal(9, 52, null)]);
  await render(<AfterMeal kg={65} leanKg={48} />);
  expect(screen.queryByText('Your last meal')).toBeNull();
});

describe('the hint before adding a food', () => {
  const rice = { kcal: 260, protein: 5, carbs: 61, fat: 1, fibre: 1 };
  const big = [1, 2, 3, 4, 5, 6].map((day) => meal(day, 60, 'sleepy'));
  const small = [1, 2, 3, 4, 5, 6].map((day) => meal(day, 25, 'awake'));

  it('says how meals of that size went, and what to add instead of what to avoid', async () => {
    clock(13, 0);
    show([...small, ...big]);
    await render(<MealHint nutrients={rice} diet="veg" />);
    screen.getByText('You were sleepy after 6 of 6 meals of this size');
    screen.getByText('A smaller helping with dal, curd or paneer may sit better.');
  });

  it('is silent without a reason', async () => {
    clock(13, 0);
    show([...small, ...big.slice(0, 3)]);
    await render(<MealHint nutrients={rice} diet="veg" />);
    expect(screen.queryByText(/sleepy/)).toBeNull();
  });
});

it('never claims more than the numbers say', () => {
  const counts = { bigger: { sleepy: 3, total: 5 }, smaller: { sleepy: 2, total: 5 } };
  expect(patternWords({ kind: 'none', ...counts })).toMatch(/could just be chance/);
  expect(patternWords({ kind: 'bigger', ...counts })).toBe(
    'Sleepy after 3 of 5 bigger meals and 2 of 5 smaller ones. So far, bigger meals make you sleepier.',
  );
  expect(patternWords({ kind: 'learning', left: 1 })).toMatch(/^1 more answer and/);
  expect(mealNames({ names: ['Rice', 'Dal'] })).toBe('Rice, Dal');
});
