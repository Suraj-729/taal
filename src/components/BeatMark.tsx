import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';

import { colors, spring, type ColorName } from '@/theme';

/** One beat per thing the app tracks, in that metric's own colour. */
const BEATS: readonly { color: ColorName; height: number }[] = [
  { color: 'move', height: 1 },
  { color: 'food', height: 0.46 },
  { color: 'protein', height: 0.74 },
  { color: 'fibre', height: 0.58 },
];

function Beat({ color, height, order }: { color: ColorName; height: number; order: number }) {
  const rise = useSharedValue(0);
  useEffect(() => {
    rise.set(withDelay(150 + order * 90, withSpring(1, spring)));
  }, [order, rise]);
  const animated = useAnimatedStyle(() => ({ height: `${rise.get() * height * 100}%` }));
  return <Animated.View style={[styles.beat, { backgroundColor: colors[color] }, animated]} />;
}

/** The Taal mark, struck once when the app is first opened. */
export function BeatMark() {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.mark}>
      {BEATS.map((beat, order) => (
        <Beat key={beat.color} {...beat} order={order} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: { flex: 1, minHeight: 200, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  // Spring overshoot is allowed, so the tallest beat needs a little headroom.
  beat: { flex: 1, borderRadius: 36, maxHeight: '106%' },
});
