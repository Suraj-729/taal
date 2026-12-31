import { buildSeries, chartDays, chartTop, compareSeries, type DayStats } from '../progress';
import { fastestKmMs, type RunPoint } from '../run';
import { countedDays, longestStreak } from '../streak';

const today = '2026-12-31';
const stats = (steps: Record<string, number>, field: keyof DayStats = 'steps') =>
  new Map(
    Object.entries(steps).map(([day, value]) => [
      day,
      { day, steps: null, runM: null, kcal: null, protein: null, fibre: null, waterMl: null, [field]: value },
    ]),
  );

describe('chart days', () => {
  it('ends today, and steps back without gaps or overlaps', () => {
    const now = chartDays(today, 7);
    const before = chartDays(today, 7, 1);
    expect([now[0], now.at(-1)]).toEqual(['2026-12-25', today]);
    expect([before[0], before.at(-1)]).toEqual(['2026-12-18', '2026-12-24']);
    expect(chartDays(today, 30)).toHaveLength(30);
  });
});

describe('averages', () => {
  const days = chartDays(today, 7);

  it('leaves out empty days and today, which is not over', () => {
    const data = stats({ '2026-12-29': 6000, '2026-12-30': 9000, [today]: 300 });
    const series = buildSeries('steps', data, days, today);
    expect(series.values).toEqual([null, null, null, null, 6000, 9000, 300]);
    expect(series).toMatchObject({ recorded: 3, average: 7500, total: 15_300 });
  });

  it('uses today when it is all there is, and says nothing about nothing', () => {
    expect(buildSeries('steps', stats({ [today]: 300 }), days, today).average).toBe(300);
    expect(buildSeries('steps', new Map(), days, today)).toMatchObject({ average: null, total: 0, recorded: 0 });
  });

  it('keeps the goal and the tallest bar inside the chart', () => {
    expect(chartTop([4000, null], 7000)).toBeCloseTo(8050, 6);
    expect(chartTop([20_000], 7000)).toBeCloseTo(21_000, 6);
    expect(chartTop([null], null)).toBeGreaterThan(0);
  });
});

describe('comparing two stretches', () => {
  const now = chartDays(today, 7);
  const before = chartDays(today, 7, 1);
  const each = (days: string[], value: number, count = days.length) =>
    stats(Object.fromEntries(days.slice(0, count).map((day) => [day, value])));

  it('compares the average day, so a forgotten day changes nothing', () => {
    const a = buildSeries('steps', each(now, 7000, 5), now, today);
    const b = buildSeries('steps', each(before, 6000), before, today);
    expect(compareSeries('steps', a, b)).toEqual({ by: 1000 });
  });

  it('calls small changes the same and stays quiet with too little', () => {
    const b = buildSeries('steps', each(before, 6000), before, today);
    expect(compareSeries('steps', buildSeries('steps', each(now, 6100), now, today), b)).toEqual({ by: 0 });
    expect(compareSeries('steps', buildSeries('steps', each(now, 9000, 2), now, today), b)).toBeNull();
  });

  it('compares runs by distance', () => {
    const run = (days: string[], m: number) =>
      buildSeries('run', stats({ [days[2]!]: m }, 'runM'), days, today);
    expect(compareSeries('run', run(now, 3000), run(before, 5000))).toEqual({ by: -2000 });
    expect(compareSeries('run', run(now, 3000), buildSeries('run', new Map(), before, today))).toBeNull();
  });
});

describe('bests', () => {
  it('finds the longest streak, and the first one in a tie', () => {
    expect(longestStreak(new Set())).toBeNull();
    const days = new Set(['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-31', '2027-01-01']);
    expect(longestStreak(days)).toEqual({ length: 2, until: '2026-12-02' });
    days.add('2026-12-30');
    expect(longestStreak(days)).toEqual({ length: 3, until: '2027-01-01' });
  });

  it('judges each day by the goals it had', () => {
    const day = (on: string, steps: number, stepGoal: number | null) => ({
      day: on, steps, waterMl: 0, stepGoal, waterGoalMl: stepGoal === null ? null : 2000,
    });
    const goals = { stepGoal: 8000, waterGoalMl: 2000 };
    const list = [day(today, 7000, 5000), day('2026-12-30', 6000, 5000), day('2026-12-29', 7500, null)];
    expect([...countedDays(list, goals, today)]).toEqual(['2026-12-30']);
  });

  it('finds the quickest full km and ignores the leftover', () => {
    const point = (seq: number, distanceM: number, movingMs: number): RunPoint => ({
      seq, at: movingMs, lat: 0, lng: 0, accuracy: 5, segment: 0, distanceM, runM: distanceM, movingMs,
    });
    const run = [point(0, 0, 0), point(1, 1000, 360_000), point(2, 2000, 690_000), point(3, 2400, 750_000)];
    expect(fastestKmMs(run)).toBe(330_000);
    expect(fastestKmMs(run.slice(0, 1))).toBe(0);
    expect(fastestKmMs([point(0, 0, 0), point(1, 900, 200_000)])).toBe(0);
  });
});
