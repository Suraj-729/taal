import { badgeOf, type BadgeId, type BadgeStanding, type Counter } from '@/logic/badges';
import { formatKm } from '@/logic/run';
import { formatWhole } from '@/logic/units';
import type { ColorName } from '@/theme';

interface Look {
  /** The colour of what it counts. Off-white for streaks and the blob, which mix several. */
  tone: Extract<ColorName, 'move' | 'food' | 'water' | 'text'>;
  bumps: number;
  depth: number;
  /** Empty for the blob, which has a face instead. */
  mark: string;
}

export const BADGE_LOOK: Record<BadgeId, Look> = {
  'run-1': { tone: 'move', bumps: 4, depth: 0.12, mark: '1' },
  'run-10': { tone: 'move', bumps: 8, depth: 0.1, mark: '10×' },
  'run-5k': { tone: 'move', bumps: 5, depth: 0.14, mark: '5K' },
  'run-10k': { tone: 'move', bumps: 10, depth: 0.09, mark: '10K' },
  'run-42k': { tone: 'move', bumps: 16, depth: 0.06, mark: '42' },
  'steps-goal': { tone: 'move', bumps: 6, depth: 0.12, mark: 'Yes' },
  'steps-10k': { tone: 'move', bumps: 12, depth: 0.07, mark: '10,000' },
  'streak-3': { tone: 'text', bumps: 3, depth: 0.16, mark: '3' },
  'streak-7': { tone: 'text', bumps: 7, depth: 0.12, mark: '7' },
  'streak-30': { tone: 'text', bumps: 0, depth: 0, mark: '30' },
  'water-7': { tone: 'water', bumps: 7, depth: 0.12, mark: '7' },
  'food-7': { tone: 'food', bumps: 7, depth: 0.12, mark: '7' },
  'full-1': { tone: 'text', bumps: 5, depth: 0.07, mark: '' },
};

const PROGRESS: Record<Counter, (value: number, goal: number) => string> = {
  runs: (value, goal) => `${value} of ${goal} runs`,
  longestRunM: (value) => `${formatKm(value)} km is your longest`,
  totalRunM: (value, goal) => `${formatKm(value)} of ${(goal / 1000).toFixed(1)} km`,
  stepDays: (value, goal) => `${value} of ${goal} days`,
  mostSteps: (value) => `${formatWhole(value)} is your most`,
  streak: (value, goal) => `${value} of ${goal} days in a row`,
  waterDays: (value, goal) => `${value} of ${goal} days`,
  foodDays: (value, goal) => `${value} of ${goal} days`,
  fullDays: (value, goal) => `${value} of ${goal} days`,
};

/** How far along a badge is. Null before there is anything to say. */
export function badgeProgress({ id, value }: BadgeStanding): { text: string; share: number } | null {
  const { counter, goal } = badgeOf(id);
  return value > 0 && value < goal ? { text: PROGRESS[counter](value, goal), share: value / goal } : null;
}
