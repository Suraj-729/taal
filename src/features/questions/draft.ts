import type { Profile, Settings } from '@/db/types';
import { calculateBmi } from '@/logic/bmi';
import { weightLossBlock, type LossBlock } from '@/logic/safety';
import type { NewProfile } from '@/store/app';

export const FIELDS = [
  'name',
  'age',
  'sex',
  'height',
  'weight',
  'activity',
  'goal',
  'diet',
] as const;
export type Field = (typeof FIELDS)[number];

export const isField = (value: unknown): value is Field =>
  typeof value === 'string' && (FIELDS as readonly string[]).includes(value);

export const NAME_MAX = 30;

export interface Draft {
  name: string;
  age: number;
  sex: Profile['sex'] | null;
  heightCm: number;
  kg: number;
  activity: Profile['activity'] | null;
  goal: Profile['goal'] | null;
  diet: Profile['diet'] | null;
  heightUnit: Settings['heightUnit'];
  weightUnit: Settings['weightUnit'];
}

/** Where the rulers rest before they are moved. Choices start empty on purpose. */
export const EMPTY_DRAFT: Draft = {
  name: '',
  age: 25,
  sex: null,
  heightCm: 165,
  kg: 65,
  activity: null,
  goal: null,
  diet: null,
  heightUnit: 'cm',
  weightUnit: 'kg',
};

export function draftLossBlock(draft: Draft): LossBlock | null {
  return weightLossBlock(draft.age, calculateBmi(draft.kg, draft.heightCm));
}

export function isAnswered(field: Field, draft: Draft): boolean {
  switch (field) {
    case 'name':
      return draft.name.trim().length > 0;
    case 'sex':
      return draft.sex !== null;
    case 'activity':
      return draft.activity !== null;
    case 'goal':
      return draft.goal !== null && !(draft.goal === 'lose' && draftLossBlock(draft) !== null);
    case 'diet':
      return draft.diet !== null;
    case 'age':
    case 'height':
    case 'weight':
      return true;
  }
}

/** Null until every question has a valid answer. */
export function toNewProfile(draft: Draft): NewProfile | null {
  const { sex, activity, goal, diet } = draft;
  if (!sex || !activity || !goal || !diet) return null;
  if (!FIELDS.every((field) => isAnswered(field, draft))) return null;
  return {
    name: draft.name.trim(),
    age: draft.age,
    sex,
    heightCm: draft.heightCm,
    activity,
    goal,
    diet,
  };
}
