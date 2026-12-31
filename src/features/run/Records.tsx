import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { Txt } from '@/components/Txt';
import { space, spring } from '@/theme';

/** Said once, right after the run that did it. */
export function Records({ records }: { records: readonly string[] }) {
  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);
  return (
    <View accessibilityLiveRegion="polite" style={styles.records}>
      {records.map((record, order) => (
        <Animated.View
          key={record}
          entering={ZoomIn.delay(350 + order * 140)
            .springify()
            .mass(spring.mass)
            .damping(spring.damping)
            .stiffness(spring.stiffness)}
          style={styles.record}>
          <Txt variant="heading" color="move">
            {record}
          </Txt>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  records: { paddingTop: space.s, gap: space.xs },
  record: { alignSelf: 'flex-start' },
});
