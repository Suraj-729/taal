import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { RollingNumber } from '@/components/RollingNumber';
import { Ruler } from '@/components/Ruler';
import { Segmented } from '@/components/Segmented';
import { Txt } from '@/components/Txt';
import { WEIGHT_SCALES } from '@/features/questions/scales';
import { bmiBand, calculateBmi, formatBmi } from '@/logic/bmi';
import type { Plan } from '@/logic/plan';
import type { BmiStandard } from '@/logic/types';
import { formatWeight, type WeightUnit } from '@/logic/units';
import { space } from '@/theme';

import { BmiScale } from './BmiScale';

const STANDARDS: readonly { value: BmiStandard; label: string }[] = [
  { value: 'indian', label: 'Indian bands' },
  { value: 'who', label: 'WHO bands' },
];

interface Props {
  plan: Plan;
  heightCm: number;
  standard: BmiStandard;
  unit: WeightUnit;
  onStandard: (standard: BmiStandard) => void;
}

/** Your BMI, and what it would be at another weight. Trying one saves nothing. */
export function BmiSection({ plan, heightCm, standard, unit, onStandard }: Props) {
  const [tryKg, setTryKg] = useState<number | null>(null);
  const trying = tryKg !== null;
  const kg = tryKg ?? plan.kg;
  const bmi = trying ? calculateBmi(kg, heightCm) : plan.bmi;
  const band = trying ? bmiBand(bmi, standard, plan.age) : plan.band;
  const text = formatBmi(bmi);
  const weight = formatWeight(kg, unit);
  const scale = WEIGHT_SCALES[unit];

  return (
    <View style={styles.all}>
      <View>
        <Txt variant="strong" color="muted" accessibilityRole="header">
          {trying ? `BMI at ${weight}` : 'BMI'}
        </Txt>
        <RollingNumber
          value={text}
          size={80}
          label={`BMI ${text}${trying ? ` at ${weight}` : ''}${band ? `, ${band.label} range` : ''}`}
        />
        {band && <Txt variant="heading">{`${band.label} range`}</Txt>}
      </View>

      {band ? (
        <>
          <BmiScale bmi={bmi} own={trying ? plan.bmi : undefined} standard={standard} activeBand={band.id} />
          <Segmented label="BMI bands" options={STANDARDS} value={standard} onChange={onStandard} />
          {trying ? (
            <View style={styles.try}>
              <Ruler
                scale={scale.scale}
                value={scale.fromMetric(kg)}
                onChange={(value) => setTryKg(scale.toMetric(value))}
                label="weight to try"
                valueText={scale.spoken(scale.fromMetric(kg))}
              />
              <Button kind="quiet" label="Back to my weight" onPress={() => setTryKg(null)} />
            </View>
          ) : (
            <Button kind="quiet" label="Try another weight" onPress={() => setTryKg(plan.kg)} />
          )}
        </>
      ) : (
        <Txt>Adult ranges don’t apply under 18. A doctor can read this number for your age.</Txt>
      )}
      <Txt variant="small" color="muted">
        BMI is an estimate from height and weight. It can’t tell muscle from fat.
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space.m, paddingTop: space.m },
  try: { gap: space.s },
});
