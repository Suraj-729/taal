import type { RulerScale } from '@/components/Ruler';
import {
  cmToInches,
  formatInches,
  inchesToCm,
  kgToLb,
  lbToKg,
  type HeightUnit,
  type WeightUnit,
} from '@/logic/units';

export const AGE_SCALE: RulerScale = {
  min: 13,
  max: 100,
  step: 1,
  majorEvery: 5,
  tickLabel: String,
};

interface UnitScale {
  scale: RulerScale;
  fromMetric: (metric: number) => number;
  toMetric: (value: number) => number;
  /** Big number on screen. */
  display: (value: number) => string;
  suffix: string;
  spoken: (value: number) => string;
}

export const HEIGHT_SCALES: Record<HeightUnit, UnitScale> = {
  cm: {
    scale: { min: 120, max: 220, step: 1, majorEvery: 10, tickLabel: String },
    fromMetric: (cm) => Math.round(cm),
    toMetric: (cm) => cm,
    display: String,
    suffix: 'cm',
    spoken: (cm) => `${cm} centimetres`,
  },
  ft: {
    scale: { min: 48, max: 86, step: 1, majorEvery: 6, tickLabel: formatInches },
    fromMetric: (cm) => Math.round(cmToInches(cm)),
    toMetric: inchesToCm,
    display: formatInches,
    suffix: '',
    spoken: (inches) => `${Math.floor(inches / 12)} feet ${inches % 12} inches`,
  },
};

export const WEIGHT_SCALES: Record<WeightUnit, UnitScale> = {
  kg: {
    scale: { min: 30, max: 250, step: 0.5, majorEvery: 10, tickLabel: String },
    fromMetric: (kg) => Math.round(kg * 2) / 2,
    toMetric: (kg) => kg,
    display: (kg) => kg.toFixed(1),
    suffix: 'kg',
    spoken: (kg) => `${kg} kilograms`,
  },
  lb: {
    scale: { min: 67, max: 551, step: 1, majorEvery: 10, tickLabel: String },
    fromMetric: (kg) => Math.round(kgToLb(kg)),
    toMetric: lbToKg,
    display: String,
    suffix: 'lb',
    spoken: (lb) => `${lb} pounds`,
  },
};
