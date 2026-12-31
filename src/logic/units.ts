export type HeightUnit = 'cm' | 'ft';
export type WeightUnit = 'kg' | 'lb';

const CM_PER_INCH = 2.54;
const KG_PER_LB = 0.45359237;

export const cmToInches = (cm: number) => cm / CM_PER_INCH;
export const inchesToCm = (inches: number) => inches * CM_PER_INCH;
export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;

export function formatInches(totalInches: number): string {
  const whole = Math.round(totalInches);
  return `${Math.floor(whole / 12)}'${whole % 12}"`;
}

export function formatHeight(cm: number, unit: HeightUnit): string {
  return unit === 'cm' ? `${Math.round(cm)} cm` : formatInches(cmToInches(cm));
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  return unit === 'kg' ? `${kg.toFixed(1)} kg` : `${Math.round(kgToLb(kg))} lb`;
}

/** Thousands separator without relying on the phone's locale. */
export function formatWhole(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
