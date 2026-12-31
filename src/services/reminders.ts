import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';

import type { PlannedReminder, Reminder, ReminderText } from '@/logic/reminders';

import { ensureChannel, REMINDER_CHANNEL } from './permissions';

/** One of each kind a day, so a new version of the same reminder replaces the old one. */
export const reminderId = ({ kind, day }: { kind: Reminder; day: string }) => `${kind}:${day}`;

/** With Taal already open, a reminder would only be in the way. The one asked for in Settings shows. */
export function setUpReminders(): void {
  Notifications.setNotificationHandler({
    handleNotification: async ({ request }) => {
      const show = request.content.data?.tryOut === true;
      return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
    },
  });
}

export async function scheduleReminder(reminder: PlannedReminder): Promise<void> {
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: reminderId(reminder),
    content: { title: reminder.title, body: reminder.body, data: { reminder: reminder.kind } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: reminder.at,
      channelId: REMINDER_CHANNEL,
    },
  });
}

/** Stops it from coming, and takes it away if it is already in the list of notifications. */
export async function removeReminder(id: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(id);
  await Notifications.dismissNotificationAsync(id);
}

export const cancelReminders = () => Notifications.cancelAllScheduledNotificationsAsync();
export const clearShownReminders = () => Notifications.dismissAllNotificationsAsync();

/** Shows one right away, so people can see that reminders reach them. */
export async function tryReminder(kind: Reminder, { title, body }: ReminderText): Promise<void> {
  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: 'try-out',
    content: { title, body, data: { reminder: kind, tryOut: true } },
    trigger: { channelId: REMINDER_CHANNEL },
  });
}

/** Calls back once for every reminder that is tapped, also when the tap opened the app. */
export function useReminderTap(onTap: (kind: unknown) => void): void {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response) return;
    Notifications.clearLastNotificationResponse();
    onTap(response.notification.request.content.data?.reminder);
  }, [response, onTap]);
}
