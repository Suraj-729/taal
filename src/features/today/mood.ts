import type { GoalProgress } from '@/logic/goals';

/** What the blob is up to. It describes the blob, never the person. */
export function blobMood({ overall, allDone }: GoalProgress): string {
  if (allDone) return 'Full to the top. What a day!';
  if (overall < 0.03) return 'Fast asleep. No rush.';
  if (overall < 0.35) return 'Waking up slowly.';
  if (overall < 0.7) return 'Finding the beat.';
  return 'So close to bursting.';
}

export function streakText(days: number): string {
  if (days === 0) return 'Reach your steps or water goal to start a streak';
  return days === 1 ? '1 day in a row' : `${days} days in a row`;
}
