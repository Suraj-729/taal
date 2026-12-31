import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { useScrub } from '@/features/charts/useScrub';
import { chartTop } from '@/logic/progress';
import { colors, spring } from '@/theme';

const HEIGHT = 156;

interface BarProps {
  /** From 0 to 1. Null draws a speck: the day exists, but nothing was recorded. */
  share: number | null;
  dim: boolean;
}

function Bar({ share, dim }: BarProps) {
  const tall = useSharedValue(0);
  useEffect(() => {
    tall.set(withSpring(share ?? 0, spring));
  }, [share, tall]);
  const grown = useAnimatedStyle(() => ({ height: Math.max(0, tall.get()) * HEIGHT }));
  return (
    <View style={styles.column}>
      {share === null && <View style={styles.speck} />}
      <Animated.View style={[styles.bar, dim && styles.dim, grown]} />
    </View>
  );
}

interface Props {
  values: readonly (number | null)[];
  goal: number | null;
  selected: number | null;
  onSelect: (index: number | null) => void;
  label: string;
  valueText: string;
}

/** One bar for each day, in ink on the metric's own colour, with the goal as a line across. */
export function BarChart({ values, goal, selected, onSelect, label, valueText }: Props) {
  const [width, setWidth] = useState(0);
  const top = chartTop(values, goal);
  const scrub = useScrub({
    count: values.length,
    selected,
    onSelect,
    nearest: (x) => Math.floor((x / Math.max(1, width)) * values.length),
  });
  return (
    <View
      {...scrub}
      accessibilityLabel={label}
      accessibilityValue={{ text: valueText }}
      style={[styles.chart, { gap: values.length > 10 ? 3 : 10 }]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {values.map((value, index) => (
        <Bar
          key={index}
          share={value === null ? null : value / top}
          dim={selected !== null && selected !== index}
        />
      ))}
      {goal !== null && (
        <View pointerEvents="none" style={[styles.goal, { bottom: (goal / top) * HEIGHT - 1.5 }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { height: HEIGHT, flexDirection: 'row', alignItems: 'flex-end' },
  // Touches belong to the whole chart, so its own coordinates are the ones that count.
  column: { flex: 1, height: HEIGHT, justifyContent: 'flex-end', pointerEvents: 'none' },
  bar: { backgroundColor: colors.ink, borderRadius: 8, borderCurve: 'continuous' },
  dim: { opacity: 0.35 },
  speck: {
    position: 'absolute',
    bottom: 0,
    alignSelf: 'center',
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.ink,
    opacity: 0.4,
  },
  goal: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.ink,
    opacity: 0.45,
  },
});
