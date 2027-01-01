import type { Count, Meal, Pattern } from '@/logic/meal';

const MOST_NAMES = 2;

/** "Rice, Dal and 2 more". */
export function mealNames({ names }: Pick<Meal, 'names'>): string {
  const each = [...new Set(names)];
  const rest = each.length - MOST_NAMES;
  return rest <= 0 ? each.join(', ') : `${each.slice(0, MOST_NAMES).join(', ')} and ${rest} more`;
}

export const times = ({ sleepy, total }: Count) => `${sleepy} of ${total}`;

/** What Taal has learned, or what it still needs. Never more certain than the numbers are. */
export function patternWords(pattern: Pattern): string {
  switch (pattern.kind) {
    case 'learning':
      return `${pattern.left} more ${pattern.left === 1 ? 'answer' : 'answers'} and Taal can compare your bigger and smaller meals.`;
    case 'same':
      return 'Your meals were all about the same size, so there is nothing to compare yet.';
    default: {
      const counts = `Sleepy after ${times(pattern.bigger)} bigger meals and ${times(pattern.smaller)} smaller ones.`;
      if (pattern.kind === 'none') return `${counts} That could just be chance.`;
      return pattern.kind === 'bigger'
        ? `${counts} So far, bigger meals make you sleepier.`
        : `${counts} So far, it isn’t the bigger meals.`;
    }
  }
}
