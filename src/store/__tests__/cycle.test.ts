import { createTestDb } from '@/db/__tests__/testDb';
import { BackupError, readBackup, writeBackup } from '@/db/backup';
import { getSealedMonths } from '@/db/diaryQueries';
import { migrate } from '@/db/migrations';
import { saveOnboarding, getSettings } from '@/db/queries';
import type { Db } from '@/db/types';
import { shiftDay } from '@/logic/dates';

import { useApp } from '../app';
import { bringBack } from '../copy';
import { diaryForCopy, useCycle } from '../cycle';

let mockDb: Db;
const mockKeys = new Map<string, string>();
const mockPhone = { secure: true, lets: true, asked: 0 };

jest.mock('@/db/client', () => ({ getDb: async () => mockDb }));
jest.mock('expo-crypto', () => jest.requireActual('@/services/__tests__/cryptoStub'));
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (name: string) => mockKeys.get(name) ?? null,
  setItemAsync: async (name: string, value: string) => void mockKeys.set(name, value),
  deleteItemAsync: async (name: string) => void mockKeys.delete(name),
}));
jest.mock('expo-local-authentication', () => ({
  SecurityLevel: { NONE: 0, SECRET: 1 },
  getEnrolledLevelAsync: async () => (mockPhone.secure ? 1 : 0),
  authenticateAsync: async () => {
    mockPhone.asked++;
    return mockPhone.lets ? { success: true } : { success: false, error: 'user_cancel' };
  },
}));
jest.mock('../run', () => ({ useRun: { getState: () => ({ abandon: async () => {} }) } }));

const cycle = () => useCycle.getState();
const day = '2027-01-01';

async function phone(): Promise<Db> {
  const db = createTestDb();
  await migrate(db);
  await saveOnboarding(
    db,
    { name: 'Test', ageWhenSet: 25, ageSetOn: day, sex: 'female', heightCm: 160, activity: 'light', goal: 'maintain', diet: 'veg' },
    await getSettings(db),
    { day, kg: 55 },
    1,
  );
  return db;
}
const switchTo = async (db: Db) => {
  mockDb = db;
  await useApp.getState().load();
};
const copyOf = async (db: Db, withDiary: boolean) => {
  let text = '';
  await writeBackup(db, day, async (part) => void (text += part), withDiary ? await diaryForCopy() : null);
  return text;
};

beforeEach(async () => {
  mockKeys.clear();
  Object.assign(mockPhone, { secure: true, lets: true, asked: 0 });
  cycle().close();
  await switchTo(await phone());
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('the diary', () => {
  it('asks once when it is turned on, and keeps what is written', async () => {
    expect(await cycle().turnOn(true)).toBe(true);
    expect(mockPhone.asked).toBe(1);
    await cycle().setDay('2026-12-30', { flow: 'heavy', symptoms: ['cramps'] });
    await cycle().setDay('2027-01-01', { symptoms: ['tired'] });
    cycle().close();
    expect(cycle().diary).toEqual({});
    await cycle().open();
    expect(cycle()).toMatchObject({
      status: 'open',
      diary: { '2026-12-30': { flow: 'heavy', symptoms: ['cramps'] }, '2027-01-01': { symptoms: ['tired'] } },
    });
  });

  it('lies unreadable in the database, and never in the same words twice', async () => {
    await cycle().turnOn(true);
    await cycle().setDay('2026-12-30', { flow: 'heavy', symptoms: ['cramps'] });
    const [first] = await getSealedMonths(mockDb);
    expect(first?.month).toBe('2026-12');
    const raw = Buffer.from(first!.sealed, 'base64').toString('latin1');
    for (const word of ['heavy', 'cramps', 'flow', '2026-12-30']) expect(raw + first!.sealed).not.toContain(word);
    await cycle().setDay('2026-12-30', { flow: 'heavy', symptoms: ['cramps'] });
    expect((await getSealedMonths(mockDb))[0]?.sealed).not.toBe(first!.sealed);
  });

  it('drops a day and a month once nothing is left in them', async () => {
    await cycle().turnOn(false);
    await cycle().setDay('2026-12-30', { flow: 'light' });
    await cycle().setDay('2026-12-30', {});
    expect(cycle().diary).toEqual({});
    expect(await getSealedMonths(mockDb)).toEqual([]);
  });

  it('marks a whole period across months without losing what was there', async () => {
    await cycle().turnOn(false);
    await cycle().setDay('2026-12-31', { flow: 'heavy', symptoms: ['tired'] });
    await cycle().setDay('2027-01-02', { flow: 'spotting' });
    await cycle().markPeriod('2026-12-30', '2027-01-02');
    expect(cycle().diary).toEqual({
      '2026-12-30': { flow: 'medium' },
      '2026-12-31': { flow: 'heavy', symptoms: ['tired'] },
      '2027-01-01': { flow: 'medium' },
      '2027-01-02': { flow: 'medium' },
    });
    expect((await getSealedMonths(mockDb)).map(({ month }) => month)).toEqual(['2026-12', '2027-01']);
  });

  it('keeps every one of many quick taps', async () => {
    await cycle().turnOn(false);
    await Promise.all(Array.from({ length: 20 }, (_, i) => cycle().setDay(shiftDay(day, i), { flow: 'light' })));
    cycle().close();
    await cycle().open();
    expect(Object.keys(cycle().diary)).toHaveLength(20);
  });
});

describe('the lock', () => {
  it('keeps the diary shut without a fingerprint or PIN', async () => {
    await cycle().turnOn(true);
    await cycle().setDay(day, { flow: 'light' });
    cycle().close();
    mockPhone.lets = false;
    await cycle().open();
    expect(cycle()).toMatchObject({ status: 'closed', diary: {} });
    await expect(cycle().setDay(day, { flow: 'heavy' })).rejects.toThrow('closed');
    expect(await diaryForCopy()).toBeNull();
    mockPhone.lets = true;
    await cycle().open();
    expect(cycle().diary[day]).toEqual({ flow: 'light' });
  });

  it('is not turned on without a screen lock, and not taken off without asking', async () => {
    mockPhone.secure = false;
    expect(await cycle().turnOn(true)).toBe(false);
    expect(useApp.getState().settings.cycleDiary).toBe(false);
    mockPhone.secure = true;
    await cycle().turnOn(true);
    mockPhone.lets = false;
    expect(await cycle().setLock(false)).toBe(false);
    expect(useApp.getState().settings.cycleLock).toBe(true);
  });

  it('does not open a diary that was closed while it asked', async () => {
    await cycle().turnOn(true);
    cycle().close();
    const opening = cycle().open();
    cycle().close();
    await opening;
    expect(cycle()).toMatchObject({ status: 'closed', diary: {} });
  });
});

describe('when things go wrong', () => {
  it('says so when the key is gone or wrong, and can start over', async () => {
    await cycle().turnOn(false);
    await cycle().setDay(day, { flow: 'light' });
    cycle().close();
    mockKeys.set('cycle-diary', Buffer.alloc(32, 7).toString('base64'));
    await cycle().open();
    expect(cycle().status).toBe('lost');
    mockKeys.clear();
    cycle().close();
    await cycle().open();
    expect(cycle().status).toBe('lost');
    await cycle().erase();
    expect(await getSealedMonths(mockDb)).toEqual([]);
    expect(useApp.getState().settings.cycleDiary).toBe(false);
  });

  it('notices when one month was put in the place of another', async () => {
    await cycle().turnOn(false);
    await cycle().setDay(day, { flow: 'light' });
    await mockDb.runAsync("UPDATE private_log SET month = '2026-11'");
    cycle().close();
    await cycle().open();
    expect(cycle().status).toBe('lost');
  });

  it('erases the diary together with its key', async () => {
    await cycle().turnOn(true);
    await cycle().setDay(day, { flow: 'light' });
    await cycle().erase();
    expect(mockKeys.size).toBe(0);
    expect(useApp.getState().settings).toMatchObject({ cycleDiary: false, cycleLock: true });
  });
});

describe('a copy', () => {
  it('leaves the diary out unless asked, and then carries it to a new phone', async () => {
    await cycle().turnOn(true);
    await cycle().setDay('2026-12-30', { flow: 'heavy', symptoms: ['mood'] });
    const without = await copyOf(mockDb, false);
    expect(without).not.toContain('heavy');
    expect(without).not.toContain('private_log');
    expect(readBackup(without).diary).toBeNull();
    const whole = await copyOf(mockDb, true);

    mockKeys.clear(); // a new phone has no key yet
    await switchTo(await phone());
    await bringBack(readBackup(whole));
    expect(useApp.getState().settings.cycleDiary).toBe(true);
    await cycle().open();
    expect(cycle().diary).toEqual({ '2026-12-30': { flow: 'heavy', symptoms: ['mood'] } });
  });

  it('without a diary leaves the one on this phone alone', async () => {
    const empty = await copyOf(mockDb, false);
    await cycle().turnOn(true);
    await cycle().setDay(day, { flow: 'light' });
    await bringBack(readBackup(empty));
    expect(useApp.getState().settings).toMatchObject({ cycleDiary: true, cycleLock: true });
    await cycle().open();
    expect(cycle().diary[day]).toEqual({ flow: 'light' });
  });

  it('is refused when its diary was tampered with', async () => {
    await cycle().turnOn(false);
    await cycle().setDay(day, { flow: 'light' });
    const text = (await copyOf(mockDb, true)).replace('"flow":"light"', '"flow":"<script>"');
    expect(() => readBackup(text)).toThrow(BackupError);
  });
});
