import { requireOptionalNativeModule } from 'expo';

export type NativeStepSource = 'healthConnect' | 'sensor' | 'none';

export interface DaySteps {
  /** Local calendar day, YYYY-MM-DD. */
  day: string;
  steps: number;
}

export interface StepCounterReading {
  /** Steps since the phone last restarted. */
  total: number;
  /** When it last restarted, in epoch milliseconds. */
  bootedAt: number;
}

export interface TaalStepsModule {
  getSource(): NativeStepSource;
  hasHealthPermission(): Promise<boolean>;
  requestHealthPermission(): Promise<boolean>;
  openHealthConnect(): void;
  readDailySteps(days: number): Promise<DaySteps[]>;
  readStepCounter(): Promise<StepCounterReading | null>;
}

/** Null where the native code does not exist: iOS for now, and tests. */
export default requireOptionalNativeModule<TaalStepsModule>('TaalSteps');
