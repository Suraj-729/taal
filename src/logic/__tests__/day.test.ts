import { daysBetween, shiftDay } from '../dates';
import { countsForStreak, goalProgress } from '../goals';
import { stepsSinceLastReading, type CounterReading } from '../stepCounter';
import { streakLength } from '../streak';

const goals = { stepGoal: 7000, waterGoalMl: 2000 };

describe('calendar days', () => {
  it('moves across months, years and leap days', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2028-03-01', -1)).toBe('2028-02-29');
    expect(daysBetween('2026-12-25', '2027-01-02')).toBe(8);
  });
});

describe('goalProgress', () => {
  const all = { ...goals, proteinG: 80, fibreG: 30 };
  const full = { steps: 7000, waterMl: 2000, protein: 80, fibre: 30 };

  it('averages the goals and caps each at full', () => {
    expect(goalProgress({ steps: 14_000, waterMl: 1000, protein: 40, fibre: 0 }, all)).toEqual({
      steps: 1,
      water: 0.5,
      protein: 0.5,
      fibre: 0,
      overall: 0.5,
      allDone: false,
    });
  });

  it('is only done when every goal is met', () => {
    expect(goalProgress(full, all).allDone).toBe(true);
    for (const goal of ['steps', 'waterMl', 'protein', 'fibre'] as const) {
      expect(goalProgress({ ...full, [goal]: full[goal] - 1 }, all).allDone).toBe(false);
    }
  });

  it('agrees with the whole grams on screen', () => {
    expect(goalProgress({ ...full, protein: 79.6 }, all).protein).toBe(1); // shows as 80 of 80
    expect(goalProgress({ ...full, protein: 79.4 }, all).protein).toBeLessThan(1);
  });
});

describe('streak', () => {
  it('counts a day when steps or water is met', () => {
    expect(countsForStreak({ steps: 7000, waterMl: 0 }, goals)).toBe(true);
    expect(countsForStreak({ steps: 0, waterMl: 2000 }, goals)).toBe(true);
    expect(countsForStreak({ steps: 6999, waterMl: 1999 }, goals)).toBe(false);
  });

  it('is not broken by a day that is still going', () => {
    const days = new Set(['2026-12-29', '2026-12-30']);
    expect(streakLength(days, '2026-12-31')).toBe(2);
    expect(streakLength(new Set([...days, '2026-12-31']), '2026-12-31')).toBe(3);
  });

  it('ends after a missed day', () => {
    expect(streakLength(new Set(['2026-12-28', '2026-12-29']), '2026-12-31')).toBe(0);
    expect(streakLength(new Set(), '2026-12-31')).toBe(0);
  });
});

describe('stepsSinceLastReading', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();
  const reading = (total: number, bootedAt: number, readAt: number): CounterReading => ({
    total,
    bootedAt,
    readAt,
  });
  const boot = at(20, 8);

  it('claims nothing on the first look unless the phone restarted today', () => {
    expect(stepsSinceLastReading(null, reading(50_000, boot, at(31, 9))).size).toBe(0);
    expect(stepsSinceLastReading(null, reading(900, at(31, 6), at(31, 9)))).toEqual(
      new Map([['2026-12-31', 900]]),
    );
  });

  it('adds the difference on the same day', () => {
    const added = stepsSinceLastReading(
      reading(1000, boot, at(31, 9)),
      reading(1650, boot + 5000, at(31, 12)),
    );
    expect(added).toEqual(new Map([['2026-12-31', 650]]));
  });

  it('starts again after a restart', () => {
    const added = stepsSinceLastReading(
      reading(9000, boot, at(31, 9)),
      reading(120, at(31, 10), at(31, 12)),
    );
    expect(added).toEqual(new Map([['2026-12-31', 120]]));
  });

  it('shares a gap over midnight by time and loses no steps', () => {
    const added = stepsSinceLastReading(
      reading(1000, boot, at(29, 18)),
      reading(4000, boot, at(31, 12)),
    );
    // 6 h, 24 h and 12 h of a 42 h gap
    expect(added.get('2026-12-29')).toBe(429);
    expect(added.get('2026-12-30')).toBe(1714);
    expect([...added.values()].reduce((a, b) => a + b, 0)).toBe(3000);
  });

  it('adds nothing when nobody moved', () => {
    const same = reading(1000, boot, at(31, 9));
    expect(stepsSinceLastReading(same, { ...same, readAt: at(31, 10) }).size).toBe(0);
  });
});
