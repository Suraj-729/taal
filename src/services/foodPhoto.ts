import { Directory, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { needsThinking, PhotoError, photoRequest, readReply } from '@/logic/photoFood';

import type { PhotoKey } from './photoKey';

/** Enough to tell dal from sambar, small enough for a slow connection. */
const LONGEST_SIDE = 1024;
const QUALITY = 0.7;
/** Free models can queue for a while. */
const PATIENCE_MS = 90_000;

export interface FoodPhoto {
  uri: string;
  width: number;
  height: number;
  base64: string;
}

/** Before Android 10 the camera needs a storage permission, which Taal doesn't ask for. */
export const canTakePhoto = Platform.OS !== 'android' || Platform.Version >= 29;

/** "blocked" means only the phone's settings can allow the camera now. Null when nothing was picked. */
export async function getPhoto(from: 'camera' | 'gallery'): Promise<string | 'refused' | 'blocked' | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, exif: false };
  if (from === 'gallery') return firstOf(await ImagePicker.launchImageLibraryAsync(options));
  const { granted, canAskAgain } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted) return canAskAgain ? 'refused' : 'blocked';
  return firstOf(await ImagePicker.launchCameraAsync(options));
}

const firstOf = (result: ImagePicker.ImagePickerResult): string | null =>
  result.canceled ? null : (result.assets[0]?.uri ?? null);

/** A photo that was taken while Android had closed Taal to make room for the camera. */
export async function getLostPhoto(): Promise<string | null> {
  const result = await ImagePicker.getPendingResultAsync();
  return result && 'canceled' in result ? firstOf(result) : null;
}

/** A small new picture from the same pixels. Where and when the photo was taken is not copied over. */
export async function shrinkPhoto(uri: string): Promise<FoodPhoto> {
  try {
    // A modern camera's full picture can be too big for memory, so it is opened at a smaller size.
    const limit = { maxWidth: 2 * LONGEST_SIDE, maxHeight: 2 * LONGEST_SIDE };
    const full = await ImageManipulator.manipulate(uri, limit).renderAsync();
    const longest = Math.max(full.width, full.height);
    const size = full.width >= full.height ? { width: LONGEST_SIDE } : { height: LONGEST_SIDE };
    const image =
      longest > LONGEST_SIDE ? await ImageManipulator.manipulate(full).resize(size).renderAsync() : full;
    const saved = await image.saveAsync({ base64: true, compress: QUALITY, format: SaveFormat.JPEG });
    if (!saved.base64) throw new Error('No picture came back');
    return { uri: saved.uri, width: saved.width, height: saved.height, base64: saved.base64 };
  } catch (error) {
    console.warn('Could not open the photo', error);
    throw new PhotoError('photo');
  }
}

/** Sends the picture and the question, and gives back the AI's words. */
export async function askAboutPhoto(
  photo: FoodPhoto,
  question: string,
  { key, model }: PhotoKey,
  signal: AbortSignal,
): Promise<string> {
  const control = new AbortController();
  const stop = () => control.abort();
  signal.addEventListener('abort', stop);
  let late = false;
  const timer = setTimeout(() => {
    late = true;
    stop();
  }, PATIENCE_MS);
  const send = async (thinking: boolean): Promise<{ status: number; body: unknown }> => {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(photoRequest(model, question, photo.base64, thinking)),
      signal: control.signal,
    });
    const body: unknown = await response.json().catch((error: unknown) => {
      if (control.signal.aborted) throw error;
      return null; // a page instead of an answer: the status says enough
    });
    return { status: response.status, body };
  };
  try {
    let reply = await send(false);
    if (needsThinking(reply.status, reply.body)) reply = await send(true);
    return readReply(reply.status, reply.body);
  } catch (error) {
    if (error instanceof PhotoError) throw error;
    throw new PhotoError(late ? 'busy' : 'offline');
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}

/** Nothing of a photo stays behind in Taal. One taken from the gallery stays there, untouched. */
export function clearPhotos(): void {
  try {
    for (const name of ['ImagePicker', 'ImageManipulator']) {
      const folder = new Directory(Paths.cache, name);
      if (folder.exists) folder.delete();
    }
  } catch (error) {
    console.warn('Could not clear food photos', error);
  }
}
