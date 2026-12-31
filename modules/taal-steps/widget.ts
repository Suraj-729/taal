import { requireOptionalNativeModule } from 'expo';

export interface TaalWidgetModule {
  /** Hands over the day as JSON. Every widget on the home screen redraws. */
  save(day: string): Promise<void>;
  /** Forgets the day, for when all data is deleted. */
  clear(): Promise<void>;
  /** How many Taal widgets are on the home screen. */
  count(): number;
  /** Asks the home screen to add one. False when it doesn't support that. */
  place(): boolean;
  /** Whether this phone can let the widget read steps while the app is closed. */
  canReadStepsClosed(): boolean;
}

/** Null where the native code does not exist: iOS for now, and tests. */
export default requireOptionalNativeModule<TaalWidgetModule>('TaalWidget');
