import { restoreBackup, type Backup, type BackupError } from '@/db/backup';
import { getDb } from '@/db/client';

import { useApp } from './app';
import { useDay } from './day';
import { useFood } from './food';
import { useRun } from './run';

/** Swaps everything on the phone for what is in a copy, then reads it all in again. */
export async function bringBack(backup: Backup): Promise<void> {
  await useRun.getState().abandon(); // a run in progress would keep writing
  await restoreBackup(await getDb(), backup);
  useDay.getState().reset();
  useFood.getState().reset();
  await useApp.getState().load();
}

export const COPY_PROBLEMS: Record<BackupError['problem'], string> = {
  other: 'That file isn’t a Taal copy. Nothing was changed.',
  newer: 'That copy is from a newer Taal. Update the app first, then try again. Nothing was changed.',
  broken: 'Part of that copy is missing, so nothing was changed.',
};
