import type { FoodSource, FormProblem } from '@/logic/food';
import type { PhotoProblem } from '@/logic/photoFood';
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
      return 'You added this food yourself.';
    case 'ai':
      return 'An AI guessed these numbers from your photo, so they are rough. Foods from Taal’s own list are more exact.';
  }
}

export const FORM_PROBLEMS: Record<FormProblem, string> = {
  name: 'Give it a name first.',
  serving: 'How much does one serving weigh? Use a number from 1 to 2,000.',
  numbers: 'Fill in calories, protein, carbs and fat as plain numbers. Use 0 if there is none.',
  'too-heavy': 'Protein, carbs and fat add up to more than the food weighs. Check the packet again.',
  'too-much-energy': 'That is more energy than pure oil. Check that the number is kcal, not kJ.',
};

export const PHOTO_PROBLEMS: Record<PhotoProblem, string> = {
  offline: 'There is no internet right now. You can try again later or add it by hand.',
  key: 'OpenRouter didn’t accept your key. Check it under Key and model.',
  credits: 'This model costs money and your OpenRouter account has no credit for it. Pick a free model under Key and model.',
  privacy:
    'Your OpenRouter privacy settings block this free model. On openrouter.ai, open Settings, then Privacy, and allow free models that may use what you send.',
  model: 'This model is gone or can’t read photos. Pick another one under Key and model.',
  limit: 'OpenRouter’s free limit is used up for now. Wait a minute, or until tomorrow if you sent many today.',
  busy: 'The AI is busy or took too long. Please try again.',
  unclear: 'The AI gave an answer Taal couldn’t read. Trying again often helps.',
  photo: 'That photo didn’t open. Please try another one.',
};
