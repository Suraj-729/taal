import { requireOptionalNativeModule } from 'expo';

export interface TaalPrivacyModule {
  /** Keeps what is on screen out of screenshots and out of the list of recent apps. */
  hide(): Promise<void>;
  show(): Promise<void>;
}

/** Null where the native code does not exist: iOS for now, and tests. */
export default requireOptionalNativeModule<TaalPrivacyModule>('TaalPrivacy');
