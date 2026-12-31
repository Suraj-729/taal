import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { colors, radius, spring, TOUCH } from '@/theme';

import { Press } from './Press';

const WIDTH = 68;
const HEIGHT = 40;
const PAD = 5;
const KNOB = HEIGHT - 2 * PAD;

interface Props {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}

/** On or off. The knob is off-white on dark, ink on off-white. */
export function Toggle({ label, value, onChange }: Props) {
  const on = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    on.set(withSpring(value ? 1 : 0, spring));
  }, [on, value]);
  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.get(), [0, 1], [colors.raised, colors.text]),
  }));
  const knob = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.get(), [0, 1], [colors.muted, colors.ink]),
    transform: [{ translateX: on.get() * (WIDTH - 2 * PAD - KNOB) }],
  }));
  return (
    <Press
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={styles.touch}>
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, knob]} />
      </Animated.View>
    </Press>
  );
}

const styles = StyleSheet.create({
  touch: { minHeight: TOUCH, justifyContent: 'center' },
  track: { width: WIDTH, height: HEIGHT, borderRadius: radius.pill, padding: PAD },
  knob: { width: KNOB, height: KNOB, borderRadius: radius.pill },
});
