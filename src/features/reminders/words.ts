import type { Reminder } from '@/logic/reminders';

/** What each reminder is, and when it stays quiet by itself. */
export const REMINDER_WORDS: Record<Reminder, { name: string; when: string }> = {
  meal: { name: 'Log a meal', when: 'Only if no food is logged that day.' },
  awake: { name: 'How awake are you?', when: 'An hour after a lunch you log, from 11 am to 4 pm.' },
  water: { name: 'Drink water', when: 'Only while your water goal is open.' },
  protein: { name: 'Protein to go', when: 'Only if you logged food and 10 g or more is left.' },
  steps: { name: 'Steps to go', when: 'Only when you last had 60% or more of your goal.' },
  streak: { name: 'Keep the streak', when: 'Only from 2 days in a row, while today is open.' },
  recap: { name: 'Your week', when: 'Sundays. Opens your charts.' },
};
