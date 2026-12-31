import { localDay } from '@/logic/dates';
import { widgetData } from '@/logic/widget';
import { getStepSource } from '@/services/steps';

import TaalWidget from '../../modules/taal-steps/widget';

import { useApp } from './app';
import { useDay } from './day';
import { useFood } from './food';

/** Even with nothing new, tell the widget now and then that its steps are still right. */
const RESEND_MS = 10 * 60_000;

let sent: { text: string; at: number } | null = null;
let stepsReadAt = 0;

/** Hands today over to the home screen widget, if anything it shows has changed. */
function send(): void {
  const app = useApp.getState();
  if (!TaalWidget || app.status !== 'ready') return;

  const kg = app.weights[0]?.kg;
  if (!app.profile || kg === undefined) {
    // Not set up yet, or everything was just deleted. The widget must forget it too.
    if (sent?.text === '') return;
    sent = { text: '', at: Date.now() };
    TaalWidget.clear().catch((error: unknown) => {
      sent = null;
      console.warn('Could not clear the widget', error);
    });
    return;
  }

  const day = useDay.getState();
  const food = useFood.getState();
  const now = new Date();
  const today = localDay(now);
  const ready = day.loaded && day.stepStatus !== 'loading' && food.status === 'ready';
  if (!ready || day.day !== today || food.day !== today) return;

  const read = day.stepStatus === 'ready';
  if (read || stepsReadAt === 0) stepsReadAt = now.getTime();
  const text = JSON.stringify(
    widgetData({
      profile: app.profile,
      settings: app.settings,
      kg,
      now,
      steps: day.steps,
      stepsKnown: read || day.steps > 0,
      healthConnect: getStepSource() === 'healthConnect',
      runs: day.runs,
      waterMl: day.waterMl,
      food: food.entries.map((entry) => entry.nutrients),
      streak: day.streak,
    }),
  );
  if (sent?.text === text && now.getTime() - sent.at < RESEND_MS) return;
  sent = { text, at: now.getTime() };
  // When the steps were read travels beside the numbers, so it alone never counts as a change.
  const saved = JSON.stringify({ ...JSON.parse(text), at: stepsReadAt });
  TaalWidget.save(saved).catch((error: unknown) => {
    sent = null; // try again with the next change
    console.warn('Could not update the widget', error);
  });
}

/** Follows everything the widget shows, outside React, for as long as the app runs. */
export function startWidget(): () => void {
  const stops = [useApp.subscribe(send), useDay.subscribe(send), useFood.subscribe(send)];
  send();
  return () => stops.forEach((stop) => stop());
}
