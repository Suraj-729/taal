import { REMINDER_DEFAULTS, REMINDERS, type Reminder, type ReminderSetting, type ReminderSettings } from '@/logic/reminders';

import type { Db } from './types';

const isReminder = (kind: string): kind is Reminder => (REMINDERS as readonly string[]).includes(kind);

/** The app's defaults, with any changes on top. */
export async function getReminders(db: Db): Promise<ReminderSettings> {
  const rows = await db.getAllAsync<{ kind: string; enabled: number; minute: number }>(
    'SELECT kind, enabled, minute FROM reminders',
  );
  const settings = { ...REMINDER_DEFAULTS };
  for (const { kind, enabled, minute } of rows) {
    if (isReminder(kind)) settings[kind] = { enabled: enabled === 1, minute };
  }
  return settings;
}

export async function saveReminder(db: Db, kind: Reminder, { enabled, minute }: ReminderSetting): Promise<void> {
  await db.runAsync(
    `INSERT INTO reminders (kind, enabled, minute) VALUES (?, ?, ?)
     ON CONFLICT (kind) DO UPDATE SET enabled = excluded.enabled, minute = excluded.minute`,
    [kind, enabled ? 1 : 0, minute],
  );
}

/** Which reminders were due between two moments. Those have been shown. */
export async function getSentReminders(db: Db, from: number, now: number): Promise<Set<Reminder>> {
  const rows = await db.getAllAsync<{ kind: string }>(
    'SELECT DISTINCT kind FROM reminder_plan WHERE at BETWEEN ? AND ?',
    [from, now],
  );
  return new Set(rows.map(({ kind }) => kind).filter(isReminder));
}

/** Replaces everything still to come. What was due earlier today is kept, older days are not. */
export async function saveReminderPlan(
  db: Db,
  plan: readonly { kind: Reminder; at: number }[],
  dayStart: number,
  now: number,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM reminder_plan WHERE at > ? OR at < ?', [now, dayStart]);
    for (const { kind, at } of plan) {
      await db.runAsync('INSERT OR IGNORE INTO reminder_plan (kind, at) VALUES (?, ?)', [kind, at]);
    }
  });
}
