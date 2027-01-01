import { calculateBmi } from './bmi';
import type { BodyInput } from './energy';
import { ADULT_AGE, MIN_BMI_FOR_LOSS } from './safety';
import type { Sex } from './types';

/**
 * Kulkarni et al. 2013, J Appl Physiol 115:1156, equation 1 (CC BY 3.0). Made from DXA scans of
 * 2,220 adults in India aged 18 to 79, with a BMI of 14 to 44. Gives the part of the body that isn't
 * fat, in kg, from age in years, height in cm and weight in kg.
 *
 * `under` and `over` are the paper's limits of agreement in people the formula had not seen: how far
 * below or above it the scan was for about 95 in 100 of them. The paper doesn't say on which side it
 * counts bone, so bone may be part of what is called fat here.
 */
const LEAN: Record<Sex, { base: number; age: number; cm: number; kg: number; under: number; over: number }> = {
  male: { base: -15.605, age: -0.032, cm: 0.192, kg: 0.502, under: -3.57, over: 4.13 },
  female: { base: -13.034, age: -0.018, cm: 0.165, kg: 0.409, under: -3.2, over: 3.24 },
};
const OLDEST = 79;
const HIGHEST_BMI = 44;
/** Nobody lives with less than this, so a range never starts lower. */
const LEAST_FAT = 0.03;

export interface Range {
  low: number;
  high: number;
}

export interface BodyFat {
  fatKg: Range;
  /** Share of body weight, 0 to 1. */
  share: Range;
  /** Body weight without the fat: the middle of the estimate. */
  leanKg: number;
}

/**
 * Body fat as a range. Null where the formula doesn't hold, and below a BMI of 18.5, where a number
 * for body fat helps nobody.
 */
export function estimateBodyFat({ kg, heightCm, age, sex }: BodyInput): BodyFat | null {
  const bmi = calculateBmi(kg, heightCm);
  if (age < ADULT_AGE || age > OLDEST || bmi < MIN_BMI_FOR_LOSS || bmi > HIGHEST_BMI) return null;
  const rule = LEAN[sex];
  const leanKg = rule.base + rule.age * age + rule.cm * heightCm + rule.kg * kg;
  const least = kg * LEAST_FAT;
  const fatKg = {
    low: Math.max(least, kg - leanKg - rule.over),
    high: Math.max(least, kg - leanKg - rule.under),
  };
  return { fatKg, share: { low: fatKg.low / kg, high: fatKg.high / kg }, leanKg };
}
