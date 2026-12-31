import type { Targets } from '@/logic/targets';

export interface MathRow {
  label: string;
  amount: number;
}

/**
 * Whole-number steps from resting burn to the calorie target. Each row is the difference
 * between rounded running totals, so the rows always add up to the number on screen.
 */
export function calorieMath(targets: Targets): MathRow[] {
  const bmr = Math.round(targets.bmr);
  const burn = Math.round(targets.burn);
  const everyday = Math.round(targets.burn - targets.tracked);
  const rows: MathRow[] = [
    { label: 'Resting burn', amount: bmr },
    { label: 'Everyday movement', amount: everyday - bmr },
  ];
  if (burn > everyday) rows.push({ label: 'Walking today', amount: burn - everyday });
  const adjustment = Math.round(targets.adjustment);
  if (adjustment !== 0) {
    rows.push({ label: adjustment < 0 ? 'To lose slowly' : 'To gain slowly', amount: adjustment });
  }
  const rest = targets.kcal - burn - adjustment;
  if (targets.heldAtBmr) {
    rows.push({ label: 'Kept at resting burn', amount: rest });
  } else if (rest !== 0) {
    const first = rows[1];
    if (first) first.amount += rest;
  }
  return rows;
}
