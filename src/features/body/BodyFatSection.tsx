import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { RollingNumber } from '@/components/RollingNumber';
import { Txt } from '@/components/Txt';
import type { BodyFat, Range } from '@/logic/bodyFat';
import { kgToLb, type WeightUnit } from '@/logic/units';
import { space } from '@/theme';

const whole = ({ low, high }: Range, by: (n: number) => number) =>
  [Math.round(by(low)), Math.round(by(high))] as const;

/** Body fat as a range. It stays closed until it is asked for, every time. */
export function BodyFatSection({ fat, unit }: { fat: BodyFat; unit: WeightUnit }) {
  const [open, setOpen] = useState(false);
  if (!open) return <Button kind="quiet" label="Estimate body fat" onPress={() => setOpen(true)} />;

  const [low, high] = whole(fat.fatKg, unit === 'kg' ? (kg) => kg : kgToLb);
  const [from, to] = whole(fat.share, (share) => share * 100);
  return (
    <View style={styles.all}>
      <View>
        <Txt variant="strong" color="muted" accessibilityRole="header">
          Body fat, somewhere in
        </Txt>
        <View style={styles.number}>
          <RollingNumber
            value={`${low}–${high}`}
            size={80}
            label={`Body fat, somewhere from ${low} to ${high} ${unit === 'kg' ? 'kilograms' : 'pounds'}`}
          />
          <Txt variant="heading" style={styles.unit} importantForAccessibility="no">
            {unit}
          </Txt>
        </View>
        <Txt variant="heading">{`${from} to ${to}% of your weight`}</Txt>
      </View>
      <Txt>
        Worked out from your weight, height, age and sex, with a formula made from body scans of 2,220
        adults in India. For about 95 in 100 people it lands inside a range this wide.
      </Txt>
      <Txt variant="small" color="muted">
        It can’t see muscle: if you train with weights, your real number is probably lower. Bone may be
        part of it. It isn’t meant for pregnancy. An estimate, not medical advice.
      </Txt>
      <Button kind="quiet" label="Close" onPress={() => setOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space.m, paddingTop: space.m },
  number: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s },
  unit: { paddingBottom: 10 },
});
