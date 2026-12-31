import { shiftDay } from '../dates';
import { isFastLoss } from '../safety';
import { weeklyRate, weightAxis, weightChange, weightTrend } from '../weight';

const today = '2026-12-31';
const ago = (days: number, kg: number) => ({ day: shiftDay(today, -days), kg });

describe('the 7-day average', () => {
  it('uses only the week up to each weigh-in, whatever the order', () => {
    const trend = weightTrend([ago(0, 70), ago(10, 80), ago(6, 72), ago(3, 71)]);
    expect(trend.map(({ kg }) => kg)).toEqual([80, 72, 71, 70]);
    // The one 10 days ago is in the week of the one 6 days ago, but not of the later ones.
    expect(trend.map(({ average }) => average)).toEqual([80, 76, 71.5, 71]);
  });

  it('drops a weigh-in once it is 7 days old', () => {
    expect(weightTrend([ago(7, 80), ago(0, 70)]).at(-1)?.average).toBe(70);
    expect(weightTrend([ago(6, 80), ago(0, 70)]).at(-1)?.average).toBe(75);
  });

  it('smooths a noisy week', () => {
    const noisy = Array.from({ length: 21 }, (_, i) => ago(i, 70 + (i % 2 === 0 ? 0.8 : -0.8)));
    const trend = weightTrend(noisy).slice(7);
    expect(Math.max(...trend.map(({ average }) => Math.abs(average - 70)))).toBeLessThan(0.15);
  });
});

describe('change', () => {
  it('compares averages, and needs two weigh-ins', () => {
    expect(weightChange(weightTrend([]))).toBeNull();
    expect(weightChange(weightTrend([ago(3, 70)]))).toBeNull();
    expect(weightChange(weightTrend([ago(30, 72), ago(0, 70)]))).toEqual({ kg: -2, days: 30 });
  });

  it('gives a weekly pace only with two weeks to go on', () => {
    expect(weeklyRate(weightTrend([ago(5, 73), ago(0, 70)]), today)).toBeNull();
    expect(weeklyRate(weightTrend([ago(14, 71), ago(0, 70)]), today)).toBeCloseTo(-0.5, 6);
    // Older weigh-ins don't dilute it.
    expect(weeklyRate(weightTrend([ago(90, 90), ago(21, 73), ago(0, 70)]), today)).toBeCloseTo(-1, 6);
  });

  it('mentions a doctor only above 1 kg a week', () => {
    expect([null, 0, 2, -0.5, -1].map(isFastLoss)).toEqual([false, false, false, false, false]);
    expect(isFastLoss(-1.1)).toBe(true);
  });
});

describe('the scale', () => {
  it('is tidy, holds every value and has a few lines', () => {
    for (const values of [[70], [70, 70.2], [68.4, 71.9], [60, 95], [150.5, 151], [149, 158]]) {
      const { min, max, ticks } = weightAxis(values, 2);
      expect(min).toBeLessThanOrEqual(Math.min(...values));
      expect(max).toBeGreaterThanOrEqual(Math.max(...values));
      expect(max - min).toBeGreaterThanOrEqual(2);
      expect(ticks.length).toBeGreaterThanOrEqual(3);
      expect(ticks.length).toBeLessThanOrEqual(6);
      expect([ticks[0], ticks.at(-1)]).toEqual([min, max]);
    }
  });
});
