import { requireOptionalNativeModule } from 'expo';

export interface TaalFilesModule {
  /** Whether this Android version can do it without a storage permission. */
  canSave(): boolean;
  /** Copies a file to the gallery (pictures) or Downloads (anything else). Returns the folder. */
  save(uri: string, name: string, mimeType: string): Promise<string>;
}

/** Null where the native code does not exist: iOS for now, and tests. */
export default requireOptionalNativeModule<TaalFilesModule>('TaalFiles');
