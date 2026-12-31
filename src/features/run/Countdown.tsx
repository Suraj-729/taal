import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';

import { COUNTDOWN_MS } from '@/store/run';
import { colors, fonts, spring } from '@/theme';

const SIZE = 300;

/** 3, 2, 1, with a tap you can feel, so nobody has to look at the phone. */
export function Countdown({ goAt, onDue }: { goAt: number; onDue: () => void }) {
  const [left, setLeft] = useState(COUNTDOWN_MS / 1000);

  useEffect(() => {
    const timer = setInterval(() => {
      const seconds = Math.ceil((goAt - Date.now()) / 1000);
      if (seconds <= 0) onDue();
      else setLeft(seconds);
    }, 100);
    return () => clearInterval(timer);
  }, [goAt, onDue]);

  useEffect(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  }, [left]);

  return (
    <View
      accessible
      accessibilityLiveRegion="assertive"
      accessibilityLabel={`Starting in ${left}`}
      style={styles.middle}>
      <Animated.Text
        key={left}
        allowFontScaling={false}
        entering={ZoomIn.springify().mass(spring.mass).damping(spring.damping).stiffness(spring.stiffness)}
        exiting={FadeOut.duration(120)}
        style={styles.number}>
        {left}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  number: {
    position: 'absolute',
    fontFamily: fonts.heavy,
    fontSize: SIZE,
    lineHeight: SIZE * 1.1,
    color: colors.move,
    includeFontPadding: false,
  },
});
