import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { Txt } from '@/components/Txt';
import { formatKm, formatPace, type Split } from '@/logic/run';
import { colors, radius, space, spring } from '@/theme';

/** The slowest km still gets a bar worth looking at. */
const SHORTEST = 0.35;

function SplitRow({ split, order, share, fastest }: {
  split: Split;
  order: number;
  share: number;
  fastest: boolean;
}) {
  const grown = useSharedValue(0);
  useEffect(() => {
    grown.set(withDelay(Math.min(order, 8) * 60, withSpring(1, spring)));
  }, [grown, order]);
  const bar = useAnimatedStyle(() => ({ width: `${share * grown.get() * 100}%` }));

  const whole = split.metres > 999.5;
  const name = whole ? String(order + 1) : formatKm(split.metres);
  const pace = formatPace(split.pace);
  return (
    <View
      accessible
      accessibilityLabel={`${whole ? `Kilometre ${order + 1}` : `Last ${name} kilometres`}, ${pace} per kilometre${fastest ? ', your fastest' : ''}`}
      style={styles.row}>
      <Txt variant="strong" color="muted" maxFontSizeMultiplier={1.4} style={styles.name}>
        {name}
      </Txt>
      <View style={styles.track}>
        <Animated.View style={[styles.bar, bar]} />
        <View style={styles.text}>
          <Txt variant="heading" color="ink">
            {pace}
          </Txt>
          {fastest && (
            <Txt variant="strong" color="ink" maxFontSizeMultiplier={1.3}>
              Fastest
            </Txt>
          )}
        </View>
      </View>
    </View>
  );
}

/** One bar per km. Longer means faster. */
export function Splits({ splits }: { splits: readonly Split[] }) {
  const full = splits.filter((s) => s.metres > 999.5);
  // The fastest bar always reaches the end, so there is room for its label inside.
  const best = Math.min(...splits.map((s) => s.pace));
  const bestFull = full.length > 1 ? Math.min(...full.map((s) => s.pace)) : null;
  return (
    <View style={styles.list}>
      {splits.map((split, order) => (
        <SplitRow
          key={order}
          split={split}
          order={order}
          share={Math.max(SHORTEST, best / split.pace)}
          fastest={split.metres > 999.5 && split.pace === bestFull}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s + space.xs, minHeight: 44 },
  name: { minWidth: 36 },
  track: { flex: 1, minHeight: 44, justifyContent: 'center' },
  bar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: radius.m,
    backgroundColor: colors.move,
  },
  text: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.m,
  },
});
