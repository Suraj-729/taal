import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { colors, spring } from '@/theme';

/** Bar heights repeat like a drum cycle: one strong beat, then lighter ones. */
const PATTERN = [1, 0.45, 0.6, 0.45];
const TALL = 32;
const REST = 8;

function Bar({ index, done }: { index: number; done: boolean }) {
  const on = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    on.set(withSpring(done ? 1 : 0, spring));
  }, [done, on]);
  const peak = TALL * (PATTERN[index % PATTERN.length] ?? 1);
  const animated = useAnimatedStyle(() => ({
    height: REST + (peak - REST) * on.get(),
    backgroundColor: interpolateColor(on.get(), [0, 1], [colors.raised, colors.text]),
  }));
  return <Animated.View style={[styles.bar, animated]} />;
}

interface Props {
  step: number;
  total: number;
}

/** Onboarding progress drawn as a rhythm: each answer strikes the next beat. */
export function BeatProgress({ step, total }: Props) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${step} of ${total}`}
      style={styles.row}>
      {Array.from({ length: total }, (_, index) => (
        <Bar key={index} index={index} done={index < step} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, height: TALL, flexDirection: 'row', alignItems: 'center', gap: 5 },
  bar: { flex: 1, maxWidth: 14, borderRadius: 7 },
});
