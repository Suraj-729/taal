import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import { BackupError, readBackup, writeBackup, type Backup } from '@/db/backup';
import type { Db } from '@/db/types';
import { localDay } from '@/logic/dates';

import TaalFiles from '../../modules/taal-steps/files';

/** A copy bigger than this would not fit in memory to read back. Years of daily runs stay under it. */
const MOST_BYTES = 150 * 1024 * 1024;
const JSON_TYPE = 'application/json';

/** Whether files can go to the gallery and Downloads. */
export const canSaveFiles = (): boolean => TaalFiles?.canSave() ?? false;

/** Puts a file where other apps can find it, and says which folder that is. */
export async function saveFile(file: File, name: string, mimeType: string): Promise<string> {
  if (!TaalFiles) throw new Error('This phone can’t save files');
  return TaalFiles.save(file.uri, name, mimeType);
}

/** Files made only to be handed to another app. */
export const cardFile = () => new File(Paths.cache, 'taal-run.png');
const copyFile = () => new File(Paths.cache, 'taal-copy.json');

async function makeCopy(db: Db, now: Date): Promise<{ file: File; name: string }> {
  const file = copyFile();
  file.create({ overwrite: true });
  const day = localDay(now);
  await writeBackup(db, day, (text) => file.write(text, { append: true }));
  return { file, name: `taal-copy-${day}.json` };
}

/** Saves a copy of everything in Downloads. */
export async function saveCopy(db: Db): Promise<string> {
  const { file, name } = await makeCopy(db, new Date());
  try {
    return await saveFile(file, name, JSON_TYPE);
  } finally {
    file.delete();
  }
}

/** Opens the share sheet with a copy of everything. */
export async function sendCopy(db: Db): Promise<void> {
  const { file } = await makeCopy(db, new Date());
  // The app it goes to may still be reading after this returns, so it is cleaned up later.
  await shareAsync(file.uri, { mimeType: JSON_TYPE, dialogTitle: 'Send your Taal copy' });
}

/** Shared files stay behind for the app that received them. They are gone the next time Taal opens. */
export function clearLeftovers(): void {
  try {
    for (const file of [cardFile(), copyFile()]) if (file.exists) file.delete();
  } catch (error) {
    console.warn('Could not clear old shared files', error);
  }
}

/** Lets the person pick a copy. Null when they change their mind. */
export async function pickCopy(): Promise<Backup | null> {
  // Phones disagree about what type a .json file is, so all of them can be picked.
  const { canceled, result } = await File.pickFileAsync({ mimeTypes: '*/*' });
  if (canceled || !result) return null;
  if ((result.size ?? 0) > MOST_BYTES) throw new BackupError('other');
  return readBackup(await result.text());
}
