import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Slab } from '@/components/Slab';
import { Txt } from '@/components/Txt';
import type { Targets } from '@/logic/targets';
import { formatWeight, formatWhole, type WeightUnit } from '@/logic/units';
import { colors, space } from '@/theme';

import { calorieMath } from './targetMath';

type SlabId = 'food' | 'protein' | 'fibre';

interface Props {
  targets: Targets;
  kg: number;
  weightUnit: WeightUnit;
  /** The part of today's burn that came from recorded runs. */
  runKcal?: number;
}

const signed = (amount: number, isFirst: boolean) =>
  isFirst ? formatWhole(amount) : `${amount < 0 ? '−' : '+'}${formatWhole(Math.abs(amount))}`;

/** The three daily targets. Tap one to see how it was worked out. */
export function TargetSlabs({ targets, kg, weightUnit, runKcal = 0 }: Props) {
  const [open, setOpen] = useState<SlabId | null>(null);
  const toggle = (id: SlabId) => () => setOpen((current) => (current === id ? null : id));

  return (
    <View>
      <Slab
        first
        tone="food"
        name="Calories to eat"
        value={formatWhole(targets.kcal)}
        unit="kcal"
        open={open === 'food'}
        onPress={toggle('food')}>
        <View style={styles.math}>
          {calorieMath(targets, runKcal).map((row, index) => (
            <View key={row.label} style={styles.row}>
              <Txt color="ink">{row.label}</Txt>
              <Txt variant="strong" color="ink">
                {signed(row.amount, index === 0)}
              </Txt>
            </View>
          ))}
          <View style={[styles.row, styles.total]}>
            <Txt variant="strong" color="ink">
              Your target
            </Txt>
            <Txt variant="strong" color="ink">
              {formatWhole(targets.kcal)}
            </Txt>
          </View>
        </View>
      </Slab>
      <Slab
        tone="protein"
        name="Protein"
        value={formatWhole(targets.proteinG)}
        unit="g"
        open={open === 'protein'}
        onPress={toggle('protein')}>
        <Txt color="ink" style={styles.note}>
          {`${targets.proteinPerKg} g for each kg, at ${formatWeight(kg, weightUnit)}. You can change this in Settings.`}
        </Txt>
      </Slab>
      <Slab
        last
        tone="fibre"
        name="Fibre"
        value={formatWhole(targets.fibreG)}
        unit="g"
        open={open === 'fibre'}
        onPress={toggle('fibre')}>
        <Txt color="ink" style={styles.note}>
          {`${targets.fibrePer1000} g for every 1,000 kcal. You can change this in Settings.`}
        </Txt>
      </Slab>
    </View>
  );
}

export function EstimateNote() {
  return (
    <Txt variant="small" color="muted">
      These numbers are estimates, not medical advice. If you have a health condition or are
      pregnant, check them with a doctor or dietitian first.
    </Txt>
  );
}

const styles = StyleSheet.create({
  math: { gap: space.xs, paddingTop: space.s },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.m },
  total: { borderTopWidth: 2, borderTopColor: colors.ink, paddingTop: space.s, marginTop: space.xs },
  note: { paddingTop: space.xs },
});
