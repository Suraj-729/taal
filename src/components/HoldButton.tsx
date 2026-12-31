import * as Haptics from 'expo-haptics';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, radius, space } from '@/theme';

import { Txt } from './Txt';

const HOLD_MS = 1500;

interface Props {
  label: string;
  /** Shown to screen-reader users, who can't hold: they get a normal confirm dialog. */
  confirmTitle: string;
  confirmBody: string;
  confirmAction: string;
  onComplete: () => void;
}

/** Fills while held and only fires when full, so it can't be hit by accident. */
export function HoldButton({ label, confirmTitle, confirmBody, confirmAction, onComplete }: Props) {
  const progress = useSharedValue(0);
  const bar = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));

  const complete = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onComplete();
  };

  const confirm = () =>
    Alert.alert(confirmTitle, confirmBody, [
      { text: 'Cancel', style: 'cancel' },
      { text: confirmAction, style: 'destructive', onPress: onComplete },
    ]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={confirm}
      onPressIn={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        progress.set(
          withTiming(1, { duration: HOLD_MS, easing: Easing.linear }, (finished) => {
            if (finished) scheduleOnRN(complete);
          }),
        );
      }}
      onPressOut={() => progress.set(withTiming(0, { duration: 180 }))}
      style={styles.button}>
      <Animated.View style={[styles.fill, bar]} />
      <View style={styles.label}>
        <Txt variant="strong">{label}</Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 64,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.line },
  label: { alignItems: 'center', paddingHorizontal: space.l, paddingVertical: space.m },
});
