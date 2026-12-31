import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { InkButton } from '@/components/InkButton';
import { RollingNumber } from '@/components/RollingNumber';
import { SlabFrame } from '@/components/Slab';
import { Txt } from '@/components/Txt';
import { GLASS_ML } from '@/logic/goals';
import { colors, space, spring } from '@/theme';

interface Props {
  waterMl: number;
  goalMl: number;
  failed: boolean;
  onDrink: () => void;
  onUndo: () => void;
}

const GLASS_HEIGHT = 56;

function Glass({ full }: { full: boolean }) {
  const level = useSharedValue(full ? 1 : 0);
  useEffect(() => {
    level.set(withSpring(full ? 1 : 0, spring));
  }, [full, level]);
  const water = useAnimatedStyle(() => ({
    height: Math.min(1, Math.max(0, level.get())) * GLASS_HEIGHT,
  }));
  return (
    <View style={styles.glass}>
      <View style={styles.empty} />
      <Animated.View style={[styles.water, water]} />
    </View>
  );
}

export function WaterSlab({ waterMl, goalMl, failed, onDrink, onUndo }: Props) {
  const glasses = Math.round(waterMl / GLASS_ML);
  const goal = Math.round(goalMl / GLASS_ML);
  return (
    <SlabFrame last tone="water">
      <Txt variant="strong" color="ink">
        Water
      </Txt>
      <View style={styles.count}>
        <RollingNumber
          value={String(glasses)}
          size={64}
          color="ink"
          label={`${glasses} of ${goal} glasses of water`}
        />
        <View style={styles.of}>
          <Txt variant="heading" color="ink" importantForAccessibility="no">
            {`of ${goal} glasses`}
          </Txt>
        </View>
      </View>
      <View
        style={styles.glasses}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        {Array.from({ length: goal }, (_, index) => (
          <Glass key={index} full={index < glasses} />
        ))}
      </View>
      <View style={styles.actions}>
        <View style={styles.drink}>
          <InkButton label="+ 1 glass" hint="Add one glass of water" onPress={onDrink} />
        </View>
        {glasses > 0 && (
          <InkButton quiet label="Undo" hint="Remove the last glass" onPress={onUndo} />
        )}
      </View>
      {failed && (
        <Txt color="ink" accessibilityLiveRegion="assertive">
          That didn’t save. Please try again.
        </Txt>
      )}
    </SlabFrame>
  );
}

const styles = StyleSheet.create({
  count: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s },
  of: { paddingBottom: 8 },
  glasses: { flexDirection: 'row', gap: 6, paddingTop: space.xs, paddingBottom: space.s },
  glass: {
    flex: 1,
    maxWidth: 34,
    height: GLASS_HEIGHT,
    borderRadius: 12,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  empty: { ...StyleSheet.absoluteFill, backgroundColor: colors.ink, opacity: 0.16 },
  water: { backgroundColor: colors.ink, borderRadius: 12 },
  actions: { flexDirection: 'row', gap: space.s },
  drink: { flex: 1 },
});
