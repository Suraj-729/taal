import {
  isDone,
  MOST_PER_DAY,
  planReminders,
  QUIET_HOURS,
  REMINDER_DEFAULTS,
  REMINDERS,
  reminderText,
  wakingMinute,
  type PlanRemindersInput,
  type Reminder,
  type TodayFacts,
} from '../reminders';

const day = '2026-12-31'; // a Thursday
const nothingYet: TodayFacts = {
  foodLogged: false, lunchAskAt: null, proteinLeftG: 82, waterLeftMl: 2000, steps: 1000, stepGoal: 7000, streak: 4, dayCounted: false,
};
const plan = (patch: Partial<PlanRemindersInput> = {}, today: Partial<TodayFacts> = {}) =>
  planReminders({
    now: new Date(2026, 11, 31, 9, 0),
    day,
    settings: REMINDER_DEFAULTS,
    quiet: QUIET_HOURS,
    sentToday: new Set(),
    today: { ...nothingYet, ...today },
    diet: 'veg',
    ...patch,
  });
const on = (which: string, reminders: ReturnType<typeof plan>) =>
  reminders.filter((r) => r.day === which).map((r) => r.kind);

it('plans today by what is still open, soonest first', () => {
  expect(on(day, plan())).toEqual(['meal', 'water', 'streak']);
  expect(new Date(plan()[0]!.at)).toEqual(new Date(2026, 11, 31, 14, 0));
  // Food is in, so the meal reminder goes and the protein one makes sense.
  expect(on(day, plan({}, { foodLogged: true, proteinLeftG: 30 }))).toEqual(['water', 'protein', 'streak']);
  expect(on(day, plan({}, { foodLogged: true, proteinLeftG: 9 }))).toEqual(['water', 'streak']);
  expect(on(day, plan({}, { steps: 4200 }))).toContain('steps');
  expect(on(day, plan({}, { steps: 4100 }))).not.toContain('steps');
  expect(on(day, plan({}, { steps: null }))).not.toContain('steps');
  expect(on(day, plan({}, { streak: 1 }))).not.toContain('streak');
});

it('says nothing about what is done', () => {
  const done: TodayFacts = {
    foodLogged: true, lunchAskAt: null, proteinLeftG: 0.4, waterLeftMl: 0, steps: 7000, stepGoal: 7000, streak: 5, dayCounted: true,
  };
  expect(on(day, plan({}, done))).toEqual([]);
  expect(REMINDERS.filter((kind) => isDone(kind, done))).toEqual(['meal', 'awake', 'water', 'protein', 'steps', 'streak']);
});

it('only promises what is true on days the app was not opened', () => {
  const later = plan({}, { foodLogged: true, proteinLeftG: 40, steps: 6000, streak: 5, dayCounted: true });
  expect(on('2027-01-01', later)).toEqual(['meal', 'water', 'streak']);
  expect(on('2027-01-02', later)).toEqual(['meal', 'water']);
  expect(on('2027-01-03', later)).toEqual(['meal', 'water', 'recap']); // Sunday
  // Tomorrow's streak isn't known while today is still open.
  expect(on('2027-01-01', plan())).toEqual(['meal', 'water']);
  // A week without opening the app is the end of it.
  expect(later.at(-1)?.day).toBe('2027-01-06');
});

it('never goes over four a day, counting the ones already shown', () => {
  const sunday = { now: new Date(2027, 0, 3, 8, 0), day: '2027-01-03' };
  const busy = { foodLogged: false, proteinLeftG: 50, steps: 6000, streak: 9 };
  const all = plan(sunday, { ...busy, foodLogged: true });
  expect(on('2027-01-03', all)).toEqual(['water', 'recap', 'protein', 'streak']);
  expect(on('2027-01-03', all)).toHaveLength(MOST_PER_DAY);

  const sentToday = new Set<Reminder>(['meal', 'water', 'steps']);
  const evening = { ...sunday, now: new Date(2027, 0, 3, 18, 45), sentToday };
  expect(on('2027-01-03', plan(evening, busy))).toEqual(['streak']);
  expect(on('2027-01-03', plan({ ...evening, sentToday: new Set([...sentToday, 'recap']) }, busy))).toEqual([]);
});

it('does not send the same one twice when its time is moved later', () => {
  const settings = { ...REMINDER_DEFAULTS, water: { enabled: true, minute: 20 * 60 } };
  const sentToday = new Set<Reminder>(['water']);
  expect(on(day, plan({ settings, sentToday, now: new Date(2026, 11, 31, 17, 0) }))).not.toContain('water');
});

it('leaves out what is off and what has passed', () => {
  const settings = { ...REMINDER_DEFAULTS, meal: { enabled: false, minute: 840 } };
  expect(plan({ settings }).some((r) => r.kind === 'meal')).toBe(false);
  expect(on(day, plan({ now: new Date(2026, 11, 31, 16, 30) }))).toEqual(['streak']);
});

it('keeps every reminder out of quiet hours, whatever time was picked', () => {
  const quiet = { from: 18 * 60, to: 12 * 60 };
  const odd = { water: { enabled: true, minute: 23 * 60 + 30 }, meal: { enabled: true, minute: 60 } };
  for (const reminder of plan({ quiet, settings: { ...REMINDER_DEFAULTS, ...odd } }, { steps: 6000 })) {
    const time = new Date(reminder.at);
    const minute = time.getHours() * 60 + time.getMinutes();
    expect(minute).toBeGreaterThanOrEqual(quiet.to);
    expect(minute).toBeLessThan(quiet.from);
  }
  expect(wakingMinute(23 * 60, QUIET_HOURS)).toBe(21 * 60 + 30);
  expect(wakingMinute(3 * 60, QUIET_HOURS)).toBe(7 * 60);
});

it('writes short, kind lines with the right numbers', () => {
  const say = (kind: Reminder, today: Partial<TodayFacts>, turn = 0, ahead = 0) =>
    reminderText(kind, { ahead, turn, today: { ...nothingYet, ...today }, diet: 'veg' });
  expect(say('water', { waterLeftMl: 750 }).title).toBe('3 glasses to go');
  expect(say('water', { waterLeftMl: 250 }).title).toBe('1 glass to go');
  expect(say('protein', { proteinLeftG: 23.6 }).title).toBe('About 24 g of protein to go');
  expect(say('steps', { steps: 5780 })).toEqual({
    title: 'About 1,200 steps to your goal',
    body: 'That’s 12 minutes of walking, or less if you moved since.',
  });
  expect(say('steps', { steps: 6960 }).body).toContain('1 minute of');
  expect(say('streak', { streak: 4 }).title).toBe('Day 5 is up for grabs');

  const blunt = /weight|fat|calorie|lazy|fail|missed|forgot|should|must|bad|guilt/i;
  for (const kind of REMINDERS) {
    for (const diet of ['veg', 'nonveg'] as const) {
      for (let turn = 0; turn < 6; turn++) {
        for (const ahead of [0, 1]) {
          const { title, body } = reminderText(kind, { ahead, turn, today: nothingYet, diet });
          expect(`${title} ${body}`).not.toMatch(blunt);
          expect(title.length).toBeLessThanOrEqual(42);
          expect(body.length).toBeLessThanOrEqual(75);
          if (diet === 'veg') expect(body).not.toMatch(/egg|chicken|fish/i);
        }
      }
    }
  }
});

describe('the question after lunch', () => {
  const on13 = { ...REMINDER_DEFAULTS, awake: { enabled: true, minute: 0 } };
  const ask = new Date(2026, 11, 31, 14, 10).getTime();

  it('is off until somebody wants it', () => {
    expect(REMINDER_DEFAULTS.awake.enabled).toBe(false);
    expect(on(day, plan({}, { foodLogged: true, lunchAskAt: ask }))).not.toContain('awake');
  });

  it('comes once, today only, at its own time', () => {
    const asked = plan({ settings: on13 }, { foodLogged: true, lunchAskAt: ask }).filter((r) => r.kind === 'awake');
    expect(asked).toMatchObject([{ day, at: ask }]);
    expect(on(day, plan({ settings: on13 }, { lunchAskAt: null }))).not.toContain('awake');
    expect(on(day, plan({ settings: on13, sentToday: new Set<Reminder>(['awake']) }, { lunchAskAt: ask }))).not.toContain('awake');
    expect(on(day, plan({ settings: on13, now: new Date(ask + 60_000) }, { lunchAskAt: ask }))).not.toContain('awake');
  });

  it('counts towards the limit and respects quiet hours', () => {
    const busy = { foodLogged: true, lunchAskAt: ask, proteinLeftG: 40, steps: 5000 };
    expect(on(day, plan({ settings: on13 }, busy))).toHaveLength(MOST_PER_DAY);
    const quiet = { from: 18 * 60, to: 15 * 60 };
    expect(on(day, plan({ settings: on13, quiet }, { lunchAskAt: ask }))).not.toContain('awake');
  });
});
