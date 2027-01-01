import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { colors, radius, spring, TOUCH } from '@/theme';

import { Press } from './Press';
import { Txt } from './Txt';

interface Props<T extends string | number> {
  options: readonly { value: T; label: string }[];
  /** Null while nothing is picked yet. */
  value: T | null;
  onChange: (value: T) => void;
  label: string;
}

const PAD = 4;

/** Two or three choices with a pill that slides to the picked one. */
export function Segmented<T extends string | number>({ options, value, onChange, label }: Props<T>) {
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const [width, setWidth] = useState(0);
  const cell = Math.max(0, (width - PAD * 2) / options.length);
  const position = useSharedValue(index);

  useEffect(() => {
    position.set(withSpring(index, spring));
  }, [index, position]);

  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: position.get() * cell }] }));

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={styles.track}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {value !== null && <Animated.View style={[styles.pill, { width: cell }, pill]} />}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Press
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={option.label}
            onPress={() => onChange(option.value)}
            style={styles.option}>
            <Txt variant="strong" color={selected ? 'ink' : 'text'} maxFontSizeMultiplier={1.4}>
              {option.label}
            </Txt>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: PAD,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
  },
  pill: {
    position: 'absolute',
    top: PAD,
    bottom: PAD,
    left: PAD,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
  },
  option: { flex: 1, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
