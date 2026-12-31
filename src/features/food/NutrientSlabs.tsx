import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Bar } from '@/components/Bar';
import { RollingNumber } from '@/components/RollingNumber';
import { Txt } from '@/components/Txt';
import type { Nutrients } from '@/logic/food';
import { foodShare } from '@/logic/goals';
import { formatWhole } from '@/logic/units';
import { colors, GUTTER, radius, space } from '@/theme';

interface HalfProps {
  tone: 'protein' | 'fibre';
  name: string;
  value: number | null;
  goal?: number;
}

function Half({ tone, name, value, goal }: HalfProps) {
  const { width } = useWindowDimensions();
  const text = value === null ? '–' : formatWhole(value);
  const of = goal === undefined ? '' : ` of ${formatWhole(goal)}`;
  return (
    <View
      accessible
      accessibilityLabel={
        value === null ? `${name}, not on the packet` : `${name}, ${text}${of} grams`
      }
      style={[styles.half, { backgroundColor: colors[tone] }]}>
      <Txt variant="strong" color="ink">
        {name}
      </Txt>
      <View style={styles.number}>
        <RollingNumber
          value={text}
          size={56}
          maxWidth={(width - 2 * GUTTER - space.s) / 2 - 2 * space.m - 28}
          color="ink"
          label=""
        />
        {value !== null && (
          <Txt variant="heading" color="ink" style={styles.unit}>
            g
          </Txt>
        )}
      </View>
      {goal !== undefined && (
        <>
          <Bar progress={foodShare(value ?? 0, goal)} />
          <Txt color="ink">{`Goal ${formatWhole(goal)} g`}</Txt>
        </>
      )}
    </View>
  );
}

interface Props {
  nutrients: Nutrients;
  goals?: { proteinG: number; fibreG: number };
}

/** Protein and fibre side by side, tucked under the calories, then carbs and fat in plain words. */
export function NutrientSlabs({ nutrients, goals }: Props) {
  const { protein, fibre, carbs, fat } = nutrients;
  return (
    <View style={styles.all}>
      <View style={styles.halves}>
        <Half tone="protein" name="Protein" value={protein} goal={goals?.proteinG} />
        <Half tone="fibre" name="Fibre" value={fibre} goal={goals?.fibreG} />
      </View>
      <View style={styles.rest}>
        <Txt>{`Carbs ${formatWhole(carbs)} g`}</Txt>
        <Txt>{`Fat ${formatWhole(fat)} g`}</Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space.m },
  halves: { flexDirection: 'row', gap: space.s, marginTop: -36 },
  half: { flex: 1, borderRadius: radius.xl, padding: space.m + space.xs, gap: space.xs },
  number: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs },
  unit: { paddingBottom: 6 },
  rest: { flexDirection: 'row', gap: space.l, paddingHorizontal: space.m + space.xs },
});
