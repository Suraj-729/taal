import type { LossBlock } from '@/logic/safety';

import type { Field } from './draft';

export const QUESTION_COPY: Record<Field, { title: string; hint: string }> = {
  name: {
    title: 'What should we call you?',
    hint: 'Only shown on this phone.',
  },
  age: {
    title: 'How old are you?',
    hint: 'Used for your resting burn. It counts up by itself each year.',
  },
  sex: {
    title: 'Which formula should we use?',
    hint: 'The calorie formula comes in two versions, based on sex. It is only used for calorie maths.',
  },
  height: {
    title: 'How tall are you?',
    hint: 'Used for BMI and resting burn.',
  },
  weight: {
    title: 'What do you weigh today?',
    hint: 'Just a starting point. A rough number is fine.',
  },
  activity: {
    title: 'How do you usually move?',
    hint: 'This sets your protein. Calories come from what you actually do each day.',
  },
  goal: {
    title: 'What are you going for?',
    hint: 'You can switch any time.',
  },
  diet: {
    title: 'What do you eat?',
    hint: 'Decides which foods come up first.',
  },
};

export const LOSS_BLOCK_COPY: Record<LossBlock, string> = {
  'under-18': 'Not offered under 18. Growing bodies need the energy.',
  'low-bmi': 'Not offered when BMI is under 18.5.',
};
