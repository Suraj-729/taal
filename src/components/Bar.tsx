import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { colors, radius, spring } from '@/theme';

/** A chunky progress bar for coloured slabs. It fills from wherever it was before. */
export function Bar({ progress }: { progress: number }) {
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(withSpring(progress, spring));
  }, [progress, shown]);
  const fill = useAnimatedStyle(() => ({
    width: `${Math.min(1, Math.max(0, shown.get())) * 100}%`,
  }));
  return (
    <View
      style={styles.track}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <View style={styles.shade} />
      <Animated.View style={[styles.fill, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 22, borderRadius: radius.pill, overflow: 'hidden' },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: colors.ink, opacity: 0.16 },
  fill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.ink },
});
