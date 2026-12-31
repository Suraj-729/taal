import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { RollingNumber } from '@/components/RollingNumber';
import { Txt } from '@/components/Txt';
import { GUTTER, space } from '@/theme';

export interface Stat {
  name: string;
  value: string;
  /** Read out in place of the bare number. */
  spoken: string;
}

interface Props {
  km: string;
  stats: readonly Stat[];
  kmSize: number;
  statSize: number;
  rollIn?: boolean;
}

/** One huge distance over a pair of columns. Always sits on a lime slab. */
export function RunStats({ km, stats, kmSize, statSize, rollIn = false }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const inside = width - 2 * (GUTTER + space.l);
  const unitRoom = 46 * Math.min(fontScale, 1.4) + space.s;
  return (
    <View style={styles.all}>
      <View style={styles.distance}>
        <RollingNumber
          value={km}
          size={kmSize}
          maxWidth={inside - unitRoom}
          color="ink"
          label={`${km} kilometres`}
          rollIn={rollIn}
        />
        <View style={{ paddingBottom: kmSize * 0.16 }}>
          <Txt variant="heading" color="ink" importantForAccessibility="no">
            km
          </Txt>
        </View>
      </View>
      <View style={styles.grid}>
        {stats.map(({ name, value, spoken }) => (
          <View key={name} style={styles.stat}>
            <Txt variant="small" color="ink" maxFontSizeMultiplier={1.4} importantForAccessibility="no">
              {name}
            </Txt>
            <RollingNumber
              value={value}
              size={statSize}
              maxWidth={inside / 2 - space.s}
              color="ink"
              label={spoken}
            />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space.xs },
  distance: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.s },
  stat: { width: '50%' },
});
