import type { FoodSource, FormProblem } from '@/logic/food';
import { formatWhole } from '@/logic/units';

/** Close enough to call it even: logging food is never exact. */
const AROUND = 0.05;

/** What is left of the calorie target. The same calm tone on both sides of it. */
export function leftToEat(kcal: number, target: number): string {
  const left = target - Math.round(kcal);
  if (Math.abs(left) <= target * AROUND) return 'Right around your target';
  return left > 0 ? `About ${formatWhole(left)} left` : `About ${formatWhole(-left)} over`;
}

export function sourceWords(source: FoodSource): string {
  switch (source.from) {
    case 'usda':
      return `Numbers from USDA FoodData Central, “${source.name}” (${source.id}).`;
    case 'cofid':
      return `Numbers from the UK government’s food table, CoFID 2021, “${source.name}”.`;
    case 'recipe': {
      const parts = source.parts.map(({ name, g }) => `${g} g ${name}`).join(', ');
      return `Worked out from a simple recipe, with USDA numbers for each part. In 100 g: ${parts}. Yours may use more or less oil and water.`;
    }
    case 'you':
      return 'You added this food, with numbers from its packet.';
  }
}

export const FORM_PROBLEMS: Record<FormProblem, string> = {
  name: 'Give it a name first.',
  serving: 'How much does one serving weigh? Use a number from 1 to 2,000.',
  numbers: 'Fill in calories, protein, carbs and fat as plain numbers. Use 0 if there is none.',
  'too-heavy': 'Protein, carbs and fat add up to more than the food weighs. Check the packet again.',
  'too-much-energy': 'That is more energy than pure oil. Check that the number is kcal, not kJ.',
};
