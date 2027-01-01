import type { Nutrients, Portion } from '@/logic/food';
import type { ActivityLevel, BmiStandard, Diet, Goal, LossPace, Sex } from '@/logic/types';
import type { HeightUnit, WeightUnit } from '@/logic/units';
import type { SQLiteDatabase } from 'expo-sqlite';

/** The part of expo-sqlite the queries use. Tests run the same SQL on Node's SQLite. */
export type Db = Pick<
  SQLiteDatabase,
  'execAsync' | 'runAsync' | 'getFirstAsync' | 'getAllAsync' | 'withTransactionAsync'
>;

export interface Profile {
  name: string;
  /** Age on the day it was entered. Use currentAge() for the age now. */
  ageWhenSet: number;
  ageSetOn: string;
  sex: Sex;
  heightCm: number;
  activity: ActivityLevel;
  goal: Goal;
  diet: Diet;
}

export interface Settings {
  heightUnit: HeightUnit;
  weightUnit: WeightUnit;
  bmiStandard: BmiStandard;
  lossPace: LossPace;
  proteinPerKg: number | null;
  fibrePer1000: number | null;
  stepGoal: number;
  waterGoalMl: number;
  /** Load street maps from the internet behind a route. */
  streetMap: boolean;
  /** No reminders from this minute of the day until `quietTo` the next morning. */
  quietFrom: number;
  quietTo: number;
  /** The share card has its colour behind it. Off means see-through. */
  cardBackground: boolean;
  /** A key from features/run/stickers.ts. */
  cardSticker: string;
  /** The cycle diary is turned on. */
  cycleDiary: boolean;
  /** Ask for a fingerprint or the phone's PIN before it opens. */
  cycleLock: boolean;
}

export interface WeightEntry {
  day: string;
  kg: number;
}

export type StepSource = 'healthConnect' | 'sensor';

/** A finished run. */
export interface Run {
  id: number;
  day: string;
  startedAt: number;
  endedAt: number;
  distanceM: number;
  /** The part of distanceM covered at running speed. */
  runM: number;
  movingMs: number;
  longestGapMs: number;
  kcal: number;
  steps: number;
  /** 0 without a full km. Null for older runs, until it is worked out. */
  fastestKmMs: number | null;
  /** The route as a small SVG path in a 100 by 100 box. */
  sketch: string;
}

/** A run that was started and never finished: either recording now, or interrupted. */
export interface OpenRun {
  id: number;
  startedAt: number;
  stepsAtStart: number | null;
}

/** One day as the streak and Home see it. Goals are the ones that were set on that day. */
export interface DayRecord {
  day: string;
  steps: number;
  waterMl: number;
  stepGoal: number | null;
  waterGoalMl: number | null;
}

/** Something eaten. The numbers are for the whole portion, as they were when it was logged. */
export interface LoggedFood {
  id: number;
  /** The food's key. The food itself may have been deleted since. */
  food: string;
  name: string;
  portion: Portion;
  nutrients: Nutrients;
}

/** A food eaten before, with the amount from last time. */
export interface RecentFood {
  food: string;
  portion: Portion;
}
