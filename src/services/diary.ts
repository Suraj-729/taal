import { aesDecryptAsync, aesEncryptAsync, AESEncryptionKey, AESSealedData } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

import type { SealedMonth } from '@/db/diaryQueries';
import { monthOf, readDiary, type Diary, type DiaryDay } from '@/logic/cycle';

/**
 * The cycle diary is sealed with AES-256-GCM before it touches the database. Its key lives in
 * Android's own key store, so a copy of the database file alone can't be read. The key never leaves
 * this phone, and is gone when the app is.
 */
const KEY = 'cycle-diary';

/** The key that should open the diary is missing or wrong. */
export class DiaryLostError extends Error {
  constructor() {
    super('The cycle diary can’t be opened with the key on this phone');
  }
}

async function readKey(): Promise<AESEncryptionKey | null> {
  const saved = await SecureStore.getItemAsync(KEY);
  return saved === null ? null : AESEncryptionKey.import(saved, 'base64');
}

async function makeKey(): Promise<AESEncryptionKey> {
  const key = await AESEncryptionKey.generate();
  await SecureStore.setItemAsync(KEY, await key.encoded('base64'));
  return key;
}

export const deleteDiaryKey = () => SecureStore.deleteItemAsync(KEY);

const bytes = (text: string) => new TextEncoder().encode(text);
const text = (data: Uint8Array) => new TextDecoder().decode(data);

/** The days of one month, or null when there is nothing in it. */
export function daysIn(diary: Diary, month: string): Record<string, DiaryDay> | null {
  const days = Object.entries(diary).filter(([day]) => monthOf(day) === month);
  return days.length > 0 ? Object.fromEntries(days) : null;
}

/** Each month carries its own name inside the seal, so two can't be swapped. */
async function seal(key: AESEncryptionKey, month: string, days: Record<string, DiaryDay>): Promise<SealedMonth> {
  const sealed = await aesEncryptAsync(bytes(JSON.stringify(days)), key, { additionalData: bytes(month) });
  return { month, sealed: await sealed.combined('base64') };
}

/** Seals these months of the diary. A month without anything in it comes back as null. */
export async function sealMonths(
  diary: Diary,
  months: readonly string[],
): Promise<{ month: string; sealed: string | null }[]> {
  const key = (await readKey()) ?? (await makeKey());
  return Promise.all(
    months.map(async (month) => {
      const days = daysIn(diary, month);
      return days ? seal(key, month, days) : { month, sealed: null };
    }),
  );
}

export async function sealDiary(diary: Diary): Promise<SealedMonth[]> {
  const months = [...new Set(Object.keys(diary).map(monthOf))];
  return (await sealMonths(diary, months)).filter((each): each is SealedMonth => each.sealed !== null);
}

/** Opens all of it. Throws DiaryLostError when the key doesn't fit. */
export async function openDiary(months: readonly SealedMonth[]): Promise<Diary> {
  if (months.length === 0) return {};
  const key = await readKey();
  if (!key) throw new DiaryLostError();
  const parts = await Promise.all(
    months.map(async ({ month, sealed }) => {
      let opened: Uint8Array;
      try {
        opened = await aesDecryptAsync(AESSealedData.fromCombined(sealed), key, { additionalData: bytes(month) });
      } catch {
        throw new DiaryLostError();
      }
      const days = readDiary(JSON.parse(text(opened)));
      if (!days) throw new Error(`The diary of ${month} is damaged`);
      return days;
    }),
  );
  return Object.assign({}, ...parts) as Diary;
}
