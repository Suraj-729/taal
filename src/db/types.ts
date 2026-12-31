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
}

export interface WeightEntry {
  day: string;
  kg: number;
}

export type StepSource = 'healthConnect' | 'sensor';

/** One day as the streak and Home see it. Goals are the ones that were set on that day. */
export interface DayRecord {
  day: string;
  steps: number;
  waterMl: number;
  stepGoal: number | null;
  waterGoalMl: number | null;
}
