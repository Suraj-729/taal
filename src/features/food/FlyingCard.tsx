import { type RefObject, useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, type ViewInstance } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Txt } from '@/components/Txt';
import { formatWhole } from '@/logic/units';
import type { Spot } from '@/store/food';
import { colors, radius, space } from '@/theme';

const FLIGHT_MS = 520;
/** Lets the screen underneath finish sliding back in first. */
const SETTLE_MS = 260;
const CARD = { width: 168, height: 84 };

interface Props {
  name: string;
  kcal: number;
  /** Where it was tapped. Food added on another screen comes up from the bottom. */
  from?: Spot;
  target: RefObject<ViewInstance | null>;
  /** How far the page is scrolled. The target is measured where it will be once back at the top. */
  scrolled: RefObject<number>;
  onLand: () => void;
}

/** What was just logged, flying into the calorie total. The total only changes when it lands. */
export function FlyingCard({ name, kcal, from, target, scrolled, onLand }: Props) {
  const { width, height } = useWindowDimensions();
  const still = useReducedMotion();
  const flight = useSharedValue(0);
  const [path, setPath] = useState<{ x: number; y: number; toX: number; toY: number } | null>(null);

  useEffect(() => {
    const total = target.current;
    if (still || !total) {
      onLand();
      return;
    }
    total.measureInWindow((x, y, totalWidth, totalHeight) => {
      setPath({
        x: from ? from.x + from.width / 2 : width / 2,
        y: from ? from.y + from.height / 2 : height - CARD.height,
        toX: x + totalWidth / 2,
        toY: y + scrolled.current + totalHeight / 2,
      });
      flight.set(
        withDelay(
          from ? 0 : SETTLE_MS,
          withTiming(1, { duration: FLIGHT_MS, easing: Easing.bezier(0.45, 0, 0.2, 1) }, () => {
            scheduleOnRN(onLand);
          }),
        ),
      );
    });
    // One card is one flight: it starts once, from where things were at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const moving = useAnimatedStyle(() => {
    if (!path) return { opacity: 0 };
    const t = flight.get();
    const arc = Math.sin(Math.PI * t) * 36;
    return {
      opacity: interpolate(t, [0, 0.02, 0.8, 1], [from ? 1 : 0, 1, 1, 0]),
      transform: [
        { translateX: path.x + (path.toX - path.x) * t - CARD.width / 2 },
        { translateY: path.y + (path.toY - path.y) * t - arc - CARD.height / 2 },
        { scale: interpolate(t, [0, 0.15, 1], [1, 1.05, 0.3]) },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.card, moving]}>
      <Txt variant="strong" color="ink" numberOfLines={1} maxFontSizeMultiplier={1.2}>
        {name}
      </Txt>
      <Txt variant="heading" color="ink" maxFontSizeMultiplier={1.2}>
        {`+${formatWhole(kcal)}`}
      </Txt>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 0,
    top: 0,
    ...CARD,
    borderRadius: radius.m,
    backgroundColor: colors.food,
    borderWidth: 3,
    borderColor: colors.ink,
    justifyContent: 'center',
    paddingHorizontal: space.m,
  },
});
