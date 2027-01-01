import * as SecureStore from 'expo-secure-store';

import { PHOTO_MODEL, PhotoError } from '@/logic/photoFood';

export interface PhotoKey {
  key: string;
  model: string;
}

/**
 * Locked away by Android's own key store, outside the database. So it is never in a copy of the
 * data, never in a log, and gone when the app is.
 */
const NAME = 'photo-ai';

export async function readPhotoKey(): Promise<PhotoKey | null> {
  const saved = await SecureStore.getItemAsync(NAME);
  if (saved === null) return null;
  const { key, model } = JSON.parse(saved) as Partial<PhotoKey>;
  return typeof key === 'string' ? { key, model: model ?? PHOTO_MODEL } : null;
}

export const savePhotoKey = (value: PhotoKey) => SecureStore.setItemAsync(NAME, JSON.stringify(value));
export const deletePhotoKey = () => SecureStore.deleteItemAsync(NAME);

/** Asks OpenRouter whether it knows this key. Nothing else is sent. */
export async function checkKey(key: string): Promise<void> {
  let status: number;
  try {
    status = (await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${key}` } })).status;
  } catch {
    throw new PhotoError('offline');
  }
  if (status === 401 || status === 403) throw new PhotoError('key');
  if (status >= 400) throw new PhotoError('busy');
}
