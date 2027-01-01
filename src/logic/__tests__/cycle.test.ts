import {
  cycleFacts,
  findCycles,
  findPeriods,
  monthGrid,
  nextPeriod,
  readDiary,
  shiftMonth,
  studentBelow,
  studentQuantile,
  symptomDays,
  tidyDay,
  worthTelling,
  type Cycle,
  type Diary,
  type DiaryDay,
  type Flow,
} from '../cycle';
import { daysBetween, shiftDay } from '../dates';

const bleeding = (start: string, days: number, flow: Flow = 'medium'): Record<string, DiaryDay> =>
  Object.fromEntries(Array.from({ length: days }, (_, i) => [shiftDay(start, i), { flow }]));
/** Periods of five days, with these gaps from one start to the next. */
const diaryOf = (start: string, lengths: readonly number[]): Diary => {
  let day = start;
  return Object.assign({}, bleeding(day, 5), ...lengths.map((length) => bleeding((day = shiftDay(day, length)), 5)));
};
const cyclesOf = (lengths: readonly number[]): Cycle[] =>
  lengths.map((length) => ({ start: '2026-01-01', length, periodDays: 5, leftOut: false }));

describe('periods', () => {
  it('joins days with a break in between, and starts anew after ten free days', () => {
    const diary = { ...bleeding('2026-10-01', 3), ...bleeding('2026-10-06', 1), ...bleeding('2026-11-20', 4) };
    expect(findPeriods(diary)).toEqual([
      { start: '2026-10-01', end: '2026-10-06', days: 6 },
      { start: '2026-11-20', end: '2026-11-23', days: 4 },
    ]);
    expect(findPeriods({ ...bleeding('2026-10-01', 1), ...bleeding('2026-10-11', 1) })).toHaveLength(1);
    expect(findPeriods({ ...bleeding('2026-10-01', 1), ...bleeding('2026-10-12', 1) })).toHaveLength(2);
  });

  it('does not take spotting or symptoms for a period', () => {
    expect(findPeriods({ '2026-10-01': { flow: 'spotting' }, '2026-10-02': { symptoms: ['tired'] } })).toEqual([]);
    const spotted = { '2026-10-01': { flow: 'spotting' }, ...bleeding('2026-10-02', 4) } as Diary;
    expect(findPeriods(spotted)[0]?.start).toBe('2026-10-02');
  });

  it('measures cycles from first day to first day, across months and years', () => {
    const cycles = findCycles(diaryOf('2026-09-01', [28, 61, 35]));
    expect(cycles.map(({ length }) => length)).toEqual([28, 61, 35]);
    expect(cycles[2]).toEqual({ start: '2026-11-29', length: 35, periodDays: 5, leftOut: false });
    expect(findCycles(bleeding('2026-09-01', 5))).toEqual([]);
  });

  it('gives the facts without cycles that were left out', () => {
    const diary = { ...diaryOf('2026-06-01', [30, 90, 34]) };
    diary['2026-07-01'] = { flow: 'medium', leftOut: true };
    expect(cycleFacts(findCycles(diary))).toEqual({ count: 2, shortest: 30, longest: 34, typical: 32 });
    expect(cycleFacts([])).toBeNull();
  });
});

describe('the next period', () => {
  const range = (lengths: readonly number[], passed: number) => {
    const found = nextPeriod(cyclesOf(lengths), '2027-01-01', shiftDay('2027-01-01', passed));
    return found.kind === 'range'
      ? [daysBetween('2027-01-01', found.from), daysBetween('2027-01-01', found.to)]
      : found;
  };

  it('needs three finished cycles', () => {
    expect(range([28, 30], 3)).toEqual({ kind: 'learning', left: 1 });
    expect(nextPeriod([...cyclesOf([28, 30]), { ...cyclesOf([90])[0]!, leftOut: true }], '2027-01-01', '2027-01-05')).toEqual({ kind: 'learning', left: 1 });
  });

  it('is narrow for a steady body and wide for an irregular one', () => {
    const [from, to] = range([28, 29, 28, 30, 29, 28], 3) as number[];
    expect(from).toBeGreaterThanOrEqual(26);
    expect(to).toBeLessThanOrEqual(31);
    const [early, late] = range([35, 52, 41, 60, 38], 3) as number[];
    expect(late! - early!).toBeGreaterThan(20);
    expect(early).toBeGreaterThan(28);
  });

  it('never points to a day that has passed, and moves on as days go by', () => {
    for (const passed of [0, 10, 28, 35, 50, 80]) {
      const found = range([35, 52, 41, 60, 38], passed);
      if (!Array.isArray(found)) continue;
      expect(found[0]).toBeGreaterThanOrEqual(passed);
      expect(found[1]).toBeGreaterThanOrEqual(found[0]!);
    }
    const [, late] = range([28, 29, 28, 30, 29, 28], 36) as number[];
    expect(late).toBeGreaterThan(36);
  });

  it('admits when it cannot tell', () => {
    expect(range([25, 110, 40, 150], 3)).toEqual({ kind: 'unclear' });
    expect(range([28, 29, 30], 91)).toEqual({ kind: 'unclear' });
  });

  it.each([
    ['steady', 29, 0.05],
    ['a little irregular', 33, 0.15],
    ['very irregular', 45, 0.3],
  ])('is right about 8 times in 10 for a %s body', (_, middle, spread) => {
    let seed = 42;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
    let hits = 0;
    let asked = 0;
    for (let person = 0; person < 1500; person++) {
      const own = middle * Math.exp(0.12 * normal());
      const length = () => Math.max(15, Math.round(own * Math.exp(spread * normal())));
      const known = Array.from({ length: 3 + (person % 8) }, length);
      const found = range(known, 2);
      if (!Array.isArray(found)) continue;
      asked++;
      const real = length();
      if (real >= found[0]! && real <= found[1]!) hits++;
    }
    expect(asked).toBeGreaterThan(300);
    // Whole days make the range of a steady body a little generous. Ranges too wide to show are left
    // out, which costs the irregular ones a little.
    expect(hits / asked).toBeGreaterThan(0.7);
    expect(hits / asked).toBeLessThan(0.97);
  });

  it('matches known values of the t distribution', () => {
    expect(studentBelow(0, 5)).toBeCloseTo(0.5, 9);
    expect(studentQuantile(0.975, 4)).toBeCloseTo(2.7764, 3);
    expect(studentQuantile(0.9, 10)).toBeCloseTo(1.3722, 3);
    expect(studentQuantile(0.1, 10)).toBeCloseTo(-1.3722, 3);
    expect(studentBelow(1.96, 1e5)).toBeCloseTo(0.975, 3);
  });
});

it('says what a doctor should hear, and only that', () => {
  const periods = (days: number) => findPeriods(bleeding('2026-10-01', days));
  expect(worthTelling([], '2027-01-01')).toEqual([]);
  expect(worthTelling(periods(5), '2026-12-30')).toEqual([]); // 90 days
  expect(worthTelling(periods(5), '2026-12-31')).toEqual(['gap']);
  expect(worthTelling(periods(7), '2026-10-20')).toEqual([]);
  expect(worthTelling(periods(8), '2026-10-20')).toEqual(['long-period']);
});

it('counts symptoms in a stretch of days', () => {
  const diary: Diary = {
    '2026-12-01': { symptoms: ['tired', 'skin'] },
    '2026-12-02': { symptoms: ['tired'], flow: 'light' },
    '2026-11-01': { symptoms: ['cramps'] },
  };
  expect(symptomDays(diary, '2026-12-01', '2026-12-31')).toEqual([{ symptom: 'tired', days: 2 }, { symptom: 'skin', days: 1 }]);
});

describe('a diary from outside', () => {
  it('comes through whole when it is one', () => {
    const diary: Diary = { '2026-12-01': { flow: 'heavy', symptoms: ['cramps', 'tired'], leftOut: true }, '2026-12-09': { symptoms: ['skin'] } };
    expect(readDiary(JSON.parse(JSON.stringify(diary)))).toEqual(diary);
    expect(readDiary({})).toEqual({});
  });

  it.each([
    [null], [[]], ['text'],
    [{ '2026-13-01': { flow: 'light' } }],
    [{ '2026-02-30': { flow: 'light' } }],
    [{ today: {} }],
    [{ '2026-12-01': { flow: 'a lot' } }],
    [{ '2026-12-01': { symptoms: 'tired' } }],
    [{ '2026-12-01': { symptoms: ['<b>'] } }],
    [{ '2026-12-01': null }],
  ])('is refused when it is not: %j', (value) => expect(readDiary(value)).toBeNull());

  it('keeps no empty days', () => {
    expect(tidyDay({ symptoms: [] })).toBeNull();
    expect(tidyDay({ leftOut: true })).toBeNull();
    expect(tidyDay({ symptoms: ['skin', 'cramps', 'skin'] })).toEqual({ symptoms: ['cramps', 'skin'] });
  });
});

it('lays out a month from Monday', () => {
  const grid = monthGrid('2027-01'); // starts on a Friday
  expect(grid[0]).toEqual([null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03']);
  expect(grid.at(-1)).toEqual(['2027-01-25', '2027-01-26', '2027-01-27', '2027-01-28', '2027-01-29', '2027-01-30', '2027-01-31']);
  expect(monthGrid('2028-02').flat().filter(Boolean)).toHaveLength(29);
  expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
});
