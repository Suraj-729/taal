import { badgeShape, BADGES, badgeStandings, nextBadges, type BadgeDay, type BadgeId } from '../badges';
import { shiftDay } from '../dates';

const goals = { stepGoal: 7000, waterGoalMl: 2000 };
const today = '2026-12-31';
const on = (day: string, patch: Partial<BadgeDay> = {}): BadgeDay => ({
  day, steps: 0, waterMl: 0, ...goals, allGoals: false, foodLogged: false, runs: [], ...patch,
});
const standing = (days: readonly BadgeDay[], id: BadgeId) =>
  badgeStandings(days, goals, today).find((badge) => badge.id === id);

it('starts with nothing', () => {
  expect(badgeStandings([], goals, today).every(({ value, day }) => value === 0 && day === null)).toBe(true);
});

it('gives each badge the day it was first reached', () => {
  const days = [
    on('2026-12-03', { runs: [5200], steps: 11_000 }),
    on('2026-12-01', { runs: [3000, 1900] }), // two runs of under 5 km don't add up to one
    on('2026-12-02', { foodLogged: true, allGoals: true, steps: 7000 }),
  ];
  expect(standing(days, 'run-1')).toEqual({ id: 'run-1', value: 3, day: '2026-12-01' });
  expect(standing(days, 'run-5k')).toEqual({ id: 'run-5k', value: 5200, day: '2026-12-03' });
  expect(standing(days, 'run-10k')?.day).toBeNull();
  expect(standing(days, 'run-42k')).toEqual({ id: 'run-42k', value: 10_100, day: null });
  expect(standing(days, 'steps-goal')?.day).toBe('2026-12-02');
  expect(standing(days, 'steps-10k')?.day).toBe('2026-12-03');
  expect(standing(days, 'full-1')?.day).toBe('2026-12-02');
});

it('counts a streak only while days follow each other', () => {
  const days = [0, 1, 3, 4, 5].map((back) => on(shiftDay(today, -back), { waterMl: 2000 }));
  expect(standing(days, 'streak-3')).toEqual({ id: 'streak-3', value: 3, day: shiftDay(today, -3) });
  expect(standing(days, 'streak-7')).toEqual({ id: 'streak-7', value: 3, day: null });
  expect(standing(days, 'water-7')?.value).toBe(5);
});

it('judges past days by their own goals and today by the current one', () => {
  const easy = { stepGoal: 3000, waterGoalMl: 1000 };
  const days = [on('2026-12-30', { ...easy, steps: 3000 }), on(today, { ...easy, steps: 3000 })];
  expect(standing(days, 'steps-goal')).toEqual({ id: 'steps-goal', value: 1, day: '2026-12-30' });
  expect(standing([on('2026-12-30', { stepGoal: null, waterGoalMl: null, steps: 6999 })], 'steps-goal')?.value).toBe(0);
});

it('offers the nearest ones next', () => {
  const standings = badgeStandings([on(today, { runs: [4900], steps: 5000 })], goals, today);
  expect(nextBadges(standings, new Set(['run-1']), 2).map(({ id }) => id)).toEqual(['run-5k', 'steps-10k']);
});

it('has ids that never repeat, and no badge about weight or eating less', () => {
  expect(new Set(BADGES.map(({ id }) => id)).size).toBe(BADGES.length);
  expect(BADGES.map(({ name, how }) => `${name} ${how}`).join()).not.toMatch(/weight|kg|calorie|less/i);
});

it('draws shapes that stay inside their box', () => {
  for (const [bumps, depth] of [[0, 0], [3, 0.16], [16, 0.06]] as const) {
    const numbers = badgeShape(bumps, depth, 72).match(/-?[\d.]+/g)!.map(Number);
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(-0.01);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(72.01);
  }
});
