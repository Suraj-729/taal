import { shiftDay, startOfDay } from './dates';
import { GLASS_ML } from './goals';
import type { Diet } from './types';
import { formatWhole } from './units';

/** In the order Settings shows them. */
export const REMINDERS = ['meal', 'awake', 'water', 'protein', 'steps', 'streak', 'recap'] as const;
export type Reminder = (typeof REMINDERS)[number];

export interface ReminderSetting {
  enabled: boolean;
  /** Minutes after midnight. */
  minute: number;
}
export type ReminderSettings = Record<Reminder, ReminderSetting>;

/** From late in one day to early in the next. */
export interface QuietHours {
  from: number;
  to: number;
}

const at = (hour: number, minute = 0) => hour * 60 + minute;

export const REMINDER_DEFAULTS: ReminderSettings = {
  meal: { enabled: true, minute: at(14) },
  // Comes an hour after lunch, whenever that was, so its own time is never used.
  awake: { enabled: false, minute: at(14) },
  water: { enabled: true, minute: at(16, 30) },
  protein: { enabled: true, minute: at(19, 30) },
  steps: { enabled: true, minute: at(18, 30) },
  streak: { enabled: true, minute: at(20, 30) },
  recap: { enabled: true, minute: at(19) },
};

export const QUIET_HOURS: QuietHours = { from: at(22), to: at(7) };
/** Quiet hours always cross midnight, so nights can never be switched off by a wrong tap. */
export const QUIET_FROM_LIMITS = { min: at(18), max: at(23, 30) } as const;
export const QUIET_TO_LIMITS = { min: at(5), max: at(12) } as const;
export const TIME_STEP = 30;

export const MOST_PER_DAY = 4;
/** After this many days without opening the app, it goes quiet by itself. */
const DAYS_AHEAD = 7;
const PROTEIN_WORTH_SAYING_G = 10;
const STEPS_NEARLY = 0.6;
const STREAK_WORTH_KEEPING = 2;
/** An ordinary walk is about 100 steps a minute. */
const STEPS_PER_MINUTE = 100;

/** Who goes first on a day with more reminders than the limit allows. */
const PRIORITY: readonly Reminder[] = ['awake', 'streak', 'recap', 'meal', 'protein', 'water', 'steps'];

/** The first and last time a reminder may have. */
export const wakingLimits = ({ from, to }: QuietHours) => ({ min: to, max: from - TIME_STEP });

/** A time moved out of quiet hours, to the nearest end of the day. */
export function wakingMinute(minute: number, quiet: QuietHours): number {
  const { min, max } = wakingLimits(quiet);
  return Math.min(max, Math.max(min, minute));
}

/** Everything reminders know about today, as of the last time the app looked. */
export interface TodayFacts {
  foodLogged: boolean;
  /** When to ask how today's lunch went. Null when there was none, or it has an answer. */
  lunchAskAt: number | null;
  proteinLeftG: number;
  waterLeftMl: number;
  /** Null when steps aren't allowed or can't be counted. */
  steps: number | null;
  stepGoal: number;
  /** Days in a row. Includes today once it counts. */
  streak: number;
  dayCounted: boolean;
}

/** Whether there is nothing left to remind about today. */
export function isDone(kind: Reminder, today: TodayFacts): boolean {
  switch (kind) {
    case 'meal':
      return today.foodLogged;
    case 'awake':
      return today.lunchAskAt === null;
    case 'water':
      return today.waterLeftMl <= 0;
    case 'protein':
      return Math.round(today.proteinLeftG) <= 0;
    case 'steps':
      return today.steps !== null && today.steps >= today.stepGoal;
    case 'streak':
      return today.dayCounted;
    case 'recap':
      return false;
  }
}

/**
 * Whether a reminder makes sense that many days from now. Only today is known, so later days get
 * the ones that are true for a day the app wasn't opened on.
 */
function fits(kind: Reminder, ahead: number, day: string, today: TodayFacts): boolean {
  if (ahead === 0 && isDone(kind, today)) return false;
  switch (kind) {
    case 'meal':
    case 'water':
      return true;
    case 'awake':
      return ahead === 0;
    case 'protein':
      return ahead === 0 && today.foodLogged && today.proteinLeftG >= PROTEIN_WORTH_SAYING_G;
    case 'steps':
      return ahead === 0 && today.steps !== null && today.steps >= today.stepGoal * STEPS_NEARLY;
    case 'streak':
      return today.streak >= STREAK_WORTH_KEEPING && (ahead === 0 || (ahead === 1 && today.dayCounted));
    case 'recap':
      return startOfDay(day).getDay() === 0; // Sunday
  }
}

export interface ReminderText {
  title: string;
  body: string;
}

const glasses = (ml: number) => {
  const count = Math.ceil(ml / GLASS_ML);
  return `${count} ${count === 1 ? 'glass' : 'glasses'}`;
};

/** Short and light. Never about weight, never about what somebody missed. */
export function reminderText(
  kind: Reminder,
  { ahead, turn, today, diet }: { ahead: number; turn: number; today: TodayFacts; diet: Diet },
): ReminderText {
  const pick = (options: readonly ReminderText[]) => options[turn % options.length]!;
  switch (kind) {
    case 'meal':
      return pick([
        { title: 'The food log is hungry', body: 'Feed it whatever you had today.' },
        { title: 'What was on the plate?', body: 'Tell Taal while you still remember.' },
        { title: 'Chai counts too', body: 'Log it in a couple of taps.' },
      ]);
    case 'awake':
      return pick([
        { title: 'How awake are you?', body: 'One tap tells Taal what this lunch did.' },
        { title: 'Lunch was an hour ago', body: 'Wide awake or ready for a nap? One tap.' },
      ]);
    case 'water':
      return ahead === 0
        ? pick([
            { title: `${glasses(today.waterLeftMl)} to go`, body: 'Your bottle has been looking at you.' },
            { title: 'Water break', body: `${glasses(today.waterLeftMl)} left today. One now is a good start.` },
          ])
        : pick([
            { title: 'Water break', body: 'Sip first, tap second.' },
            { title: 'A glass for you, a glass for the blob', body: 'It gets thirsty as well.' },
          ]);
    case 'protein': {
      const left = `About ${Math.round(today.proteinLeftG)} g of protein to go`;
      return diet === 'veg'
        ? pick([
            { title: left, body: 'Dal, curd or paneer would do nicely.' },
            { title: left, body: 'Chana, soya or a bowl of curd can help.' },
          ])
        : pick([
            { title: left, body: 'Eggs, chicken or curd would do nicely.' },
            { title: left, body: 'Dal, fish or a couple of eggs can help.' },
          ]);
    }
    case 'steps': {
      const left = Math.max(1, today.stepGoal - (today.steps ?? 0));
      const about = left >= 100 ? Math.round(left / 100) * 100 : left;
      const minutes = Math.max(1, Math.round(about / STEPS_PER_MINUTE));
      return {
        title: `About ${formatWhole(about)} steps to your goal`,
        body: `That’s ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} of walking, or less if you moved since.`,
      };
    }
    case 'streak':
      return pick([
        { title: `Day ${today.streak + 1} is up for grabs`, body: 'Reach your steps or your water to add it. Rest days are fine too.' },
        { title: `${today.streak} days in a row so far`, body: 'Steps or water makes it one more. No pressure.' },
      ]);
    case 'recap':
      return pick([
        { title: 'Your week, in charts', body: 'Steps, runs, food and water, all in one place.' },
        { title: 'That was a week', body: 'Come and see what it looked like.' },
      ]);
  }
}

export interface PlannedReminder extends ReminderText {
  kind: Reminder;
  day: string;
  /** Epoch milliseconds. */
  at: number;
}

export interface PlanRemindersInput {
  now: Date;
  /** The day `now` falls on. */
  day: string;
  settings: ReminderSettings;
  quiet: QuietHours;
  /** Shown already today. They count towards the limit and never come twice. */
  sentToday: ReadonlySet<Reminder>;
  today: TodayFacts;
  diet: Diet;
}

/** What to show over the next week, soonest first. Worked out again whenever something changes. */
export function planReminders(input: PlanRemindersInput): PlannedReminder[] {
  const { now, settings, quiet, sentToday, today, diet } = input;
  const plan: PlannedReminder[] = [];
  for (let ahead = 0; ahead < DAYS_AHEAD; ahead++) {
    const day = shiftDay(input.day, ahead);
    const turn = Math.round(startOfDay(day).getTime() / 86_400_000);
    const room = MOST_PER_DAY - (ahead === 0 ? sentToday.size : 0);
    const when = (kind: Reminder) =>
      kind === 'awake' ? (today.lunchAskAt ?? 0) : whenOn(day, settings[kind].minute, quiet);
    const chosen = PRIORITY.filter((kind) => {
      if (!settings[kind].enabled || (ahead === 0 && sentToday.has(kind))) return false;
      return when(kind) > now.getTime() && fits(kind, ahead, day, today) && !isQuiet(when(kind), quiet);
    }).slice(0, Math.max(0, room));
    for (const kind of chosen) {
      plan.push({
        kind,
        day,
        at: when(kind),
        ...reminderText(kind, { ahead, turn, today, diet }),
      });
    }
  }
  return plan.sort((a, b) => a.at - b.at);
}

/** Only a time that follows a meal can fall in quiet hours. The others are moved out of them. */
function isQuiet(time: number, { from, to }: QuietHours): boolean {
  const date = new Date(time);
  const minute = date.getHours() * 60 + date.getMinutes();
  return minute >= from || minute < to;
}

function whenOn(day: string, minute: number, quiet: QuietHours): number {
  const time = startOfDay(day);
  time.setHours(0, wakingMinute(minute, quiet)); // through the clock, so it stays right when clocks change
  return time.getTime();
}
