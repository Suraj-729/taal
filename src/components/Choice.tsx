import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors, fade, radius, space } from '@/theme';

import { Press } from './Press';
import { Txt } from './Txt';

interface Props {
  title: string;
  detail?: string;
  selected: boolean;
  /** When set, the option can't be picked and this says why. */
  blockedReason?: string;
  onPress: () => void;
}

export function Choice({ title, detail, selected, blockedReason, onPress }: Props) {
  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.set(withTiming(selected ? 1 : 0, fade));
  }, [selected, on]);
  const fill = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.get(), [0, 1], [colors.surface, colors.text]),
  }));

  const blocked = blockedReason !== undefined;
  const note = blockedReason ?? detail;
  return (
    <Press
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: blocked }}
      accessibilityLabel={note ? `${title}. ${note}` : title}
      disabled={blocked}
      onPress={onPress}>
      <Animated.View style={[styles.card, fill, blocked && styles.blocked]}>
        <View style={styles.text}>
          <Txt variant="heading" color={selected ? 'ink' : blocked ? 'muted' : 'text'}>
            {title}
          </Txt>
          {note && (
            <Txt variant="small" color={selected ? 'ink' : 'muted'}>
              {note}
            </Txt>
          )}
        </View>
      </Animated.View>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 84,
    borderRadius: radius.l,
    paddingHorizontal: space.l,
    paddingVertical: space.m,
    justifyContent: 'center',
  },
  blocked: { backgroundColor: colors.base, borderWidth: 2, borderColor: colors.raised },
  text: { gap: space.xs },
});
