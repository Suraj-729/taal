import type { Flow, NextPeriod, Symptom, Worth } from '@/logic/cycle';
import { formatDay } from '@/logic/dates';

export const FLOW_WORDS: Record<Flow, string> = {
  spotting: 'Spotting',
  light: 'Light',
  medium: 'Medium',
  heavy: 'Heavy',
};

export const SYMPTOM_WORDS: Record<Symptom, string> = {
  cramps: 'Cramps',
  tired: 'Tired',
  mood: 'Mood swings',
  sleep: 'Slept badly',
  headache: 'Headache',
  bloating: 'Bloating',
  skin: 'Breakouts',
  'hair-loss': 'Hair fall',
  'hair-growth': 'More body hair',
  pain: 'Belly or back pain',
};

/** "12 to 27 Jan", or "28 Jan to 9 Feb". */
export function dayRange(from: string, to: string, today: string): string {
  if (from === to) return formatDay(from, today);
  const [first, last] = [formatDay(from, today), formatDay(to, today)];
  if (first === 'Today') return `today to ${last}`;
  return from.slice(0, 7) === to.slice(0, 7) ? `${Number(from.slice(8))} to ${last}` : `${first} to ${last}`;
}

export function nextWords(next: NextPeriod, today: string): string {
  switch (next.kind) {
    case 'range':
      return `Next period likely ${dayRange(next.from, next.to, today)}`;
    case 'learning':
      return `${next.left} more finished ${next.left === 1 ? 'cycle' : 'cycles'} and Taal can give you dates`;
    case 'unclear':
      return 'Too hard to say when the next one starts';
  }
}

export const WORTH_WORDS: Record<Worth, { title: string; body: string }> = {
  gap: {
    title: 'More than 90 days without a period',
    body: 'There can be many reasons, and pregnancy is one. A doctor can help find out. If you only forgot to write one down, mark it in the calendar.',
  },
  'long-period': {
    title: 'That period went on for more than 7 days',
    body: 'That is worth telling a doctor.',
  },
};
