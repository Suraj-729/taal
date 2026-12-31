import { formatAmount } from '@/logic/food';
import { GLASS_ML } from '@/logic/goals';
import type { Comparison, Metric, Series, Span } from '@/logic/progress';
import { formatKm } from '@/logic/run';
import type { Targets } from '@/logic/targets';
import { formatWhole } from '@/logic/units';

export type Tone = 'move' | 'food' | 'protein' | 'fibre' | 'water';

interface MetricWords {
  name: string;
  tone: Tone;
  unit: string;
  format: (value: number) => string;
}

export const METRIC_WORDS: Record<Metric, MetricWords> = {
  steps: { name: 'Steps', tone: 'move', unit: 'steps', format: formatWhole },
  run: { name: 'Running', tone: 'move', unit: 'km', format: formatKm },
  kcal: { name: 'Calories', tone: 'food', unit: 'kcal', format: formatWhole },
  protein: { name: 'Protein', tone: 'protein', unit: 'g', format: formatWhole },
  fibre: { name: 'Fibre', tone: 'fibre', unit: 'g', format: formatWhole },
  water: {
    name: 'Water',
    tone: 'water',
    unit: 'glasses',
    format: (ml) => formatAmount(ml / GLASS_ML),
  },
};

/** The line across the chart, and what to call it. Running has no goal, so no line. */
export function goalOf(
  metric: Metric,
  goals: { stepGoal: number; waterGoalMl: number },
  rest: Targets,
): { value: number; text: string } | null {
  const { format, unit } = METRIC_WORDS[metric];
  switch (metric) {
    case 'run':
      return null;
    case 'steps':
      return { value: goals.stepGoal, text: `Goal ${format(goals.stepGoal)}` };
    case 'water':
      return { value: goals.waterGoalMl, text: `Goal ${format(goals.waterGoalMl)} ${unit}` };
    case 'kcal':
      // The real target rises with activity, so each past day had its own.
      return { value: rest.kcal, text: `Rest-day target ${format(rest.kcal)}` };
    case 'protein':
      return { value: rest.proteinG, text: `Goal ${format(rest.proteinG)} g` };
    case 'fibre':
      return { value: rest.fibreG, text: `Goal ${format(rest.fibreG)} g` };
  }
}

/** How much of the stretch has data behind it. */
export function recordedText(metric: Metric, { recorded }: Series, span: Span): string {
  if (recorded === 0) return 'Nothing here yet';
  if (metric === 'run') return recorded === 1 ? '1 day with a run' : `${recorded} days with a run`;
  return `${recorded} of ${span} days`;
}

/** "About 1,200", not "about 1,199". */
function roundly(metric: Metric, value: number): number {
  if (metric !== 'steps' && metric !== 'kcal') return value;
  const step = value >= 1000 ? 100 : 10;
  return Math.max(step, Math.round(value / step) * step);
}

/** This stretch against the one before, in one plain sentence. It takes no side. */
export function compareText(metric: Metric, { by }: Comparison, span: Span): string {
  const before = `than the ${span} days before`;
  if (by === 0) return `About the same as the ${span} days before`;
  const { format, unit } = METRIC_WORDS[metric];
  const size = format(roundly(metric, Math.abs(by)));
  const way = by > 0 ? 'more' : metric === 'steps' || metric === 'water' ? 'fewer' : 'less';
  if (metric === 'run') return `${size} km ${way} ${before}`;
  if (metric === 'steps' || metric === 'water') {
    return `About ${size} ${way} ${size === '1' ? unit.replace(/(es|s)$/, '') : unit} a day ${before}`;
  }
  return `About ${size} ${unit} a day ${way} ${before}`;
}
