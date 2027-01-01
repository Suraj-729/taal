import { restoreBackup, type Backup, type BackupError } from '@/db/backup';
import { getDb } from '@/db/client';
import { hasDiary, replaceSealedMonths } from '@/db/diaryQueries';
import { getSettings, saveSettings } from '@/db/queries';
import { sealDiary } from '@/services/diary';

import { useApp } from './app';
import { useCycle } from './cycle';
import { useDay } from './day';
import { useFood } from './food';
import { useRun } from './run';

/**
 * Swaps everything on the phone for what is in a copy, then reads it all in again. A cycle diary on
 * this phone stays, unless the copy brings its own.
 */
export async function bringBack(backup: Backup): Promise<void> {
  await useRun.getState().abandon(); // a run in progress would keep writing
  const db = await getDb();
  const { cycleDiary, cycleLock } = useApp.getState().settings;
  const diary = backup.diary && (await sealDiary(backup.diary));
  await restoreBackup(db, backup);
  if (diary) {
    await replaceSealedMonths(db, diary);
    await saveSettings(db, { ...(await getSettings(db)), cycleDiary: true });
  } else if (await hasDiary(db)) {
    await saveSettings(db, { ...(await getSettings(db)), cycleDiary, cycleLock });
  }
  useCycle.getState().close();
  useDay.getState().reset();
  useFood.getState().reset();
  await useApp.getState().load();
}

export const COPY_PROBLEMS: Record<BackupError['problem'], string> = {
  other: 'That file isn’t a Taal copy. Nothing was changed.',
  newer: 'That copy is from a newer Taal. Update the app first, then try again. Nothing was changed.',
  broken: 'Part of that copy is missing, so nothing was changed.',
};
