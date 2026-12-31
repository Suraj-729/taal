import { ADULT_AGE } from './safety';
import type { BmiStandard } from './types';

export type BmiBandId = 'underweight' | 'normal' | 'overweight' | 'obese';

export interface BmiBand {
  id: BmiBandId;
  label: string;
  /** Inclusive lower edge. */
  from: number;
  /** Exclusive upper edge. */
  to: number;
}

const UNDERWEIGHT_BELOW = 18.5;
const EDGES: Record<BmiStandard, { overweight: number; obese: number }> = {
  indian: { overweight: 23, obese: 25 },
  who: { overweight: 25, obese: 30 },
};

export function calculateBmi(kg: number, heightCm: number): number {
  if (!(kg > 0) || !(heightCm > 0)) {
    throw new RangeError('Weight and height must be above zero');
  }
  const metres = heightCm / 100;
  return kg / (metres * metres);
}

export function bmiBands(standard: BmiStandard): BmiBand[] {
  const { overweight, obese } = EDGES[standard];
  return [
    { id: 'underweight', label: 'Underweight', from: 0, to: UNDERWEIGHT_BELOW },
    { id: 'normal', label: 'Normal', from: UNDERWEIGHT_BELOW, to: overweight },
    { id: 'overweight', label: 'Overweight', from: overweight, to: obese },
    { id: 'obese', label: 'Obese', from: obese, to: Infinity },
  ];
}

/**
 * Bands are compared on the unrounded BMI. The displayed value is rounded down to one
 * decimal (see formatBmi) so the number on screen can never contradict its band.
 * Adult bands do not apply under 18, so those ages get null.
 */
export function bmiBand(bmi: number, standard: BmiStandard, age: number): BmiBand | null {
  if (age < ADULT_AGE) return null;
  return bmiBands(standard).find((band) => bmi >= band.from && bmi < band.to) ?? null;
}

export function formatBmi(bmi: number): string {
  // The epsilon stops 23 stored as 22.999999999 from showing as 22.9.
  return (Math.floor((bmi + 1e-9) * 10) / 10).toFixed(1);
}
