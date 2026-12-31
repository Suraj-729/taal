import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View, type LayoutRectangle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space, spring, TOUCH, type } from '@/theme';

import { Press } from './Press';
import { Txt } from './Txt';

const PAD = 6;
const GUTTER = space.s + space.xs;
const TAB_PAD = 6;
const MAX_SCALE = 1.15;
/** Average letter width of Inter SemiBold, as a share of font size. */
const LETTER = 0.57;

/** The largest text size, up to the usual one, at which every word fits side by side. */
function fitWords(words: readonly string[], width: number, fontScale: number): number {
  const room = width - 2 * (GUTTER + PAD) - words.length * 2 * TAB_PAD;
  const letters = words.join('').length;
  return Math.min(type.strong.fontSize, room / (letters * LETTER * Math.min(fontScale, MAX_SCALE)));
}

/** Words instead of icons. The pill stretches and slides to fit whichever word is active. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { width: screen, fontScale } = useWindowDimensions();
  const words = state.routes.map((route) => descriptors[route.key]?.options.title ?? route.name);
  const fontSize = fitWords(words, screen, fontScale);
  const [layouts, setLayouts] = useState<Record<string, LayoutRectangle>>({});
  const activeKey = state.routes[state.index]?.key ?? '';
  const active = layouts[activeKey];

  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const activeX = active?.x;
  const activeWidth = active?.width;

  useEffect(() => {
    if (activeX === undefined || activeWidth === undefined) return;
    const firstPlacement = width.get() === 0;
    x.set(firstPlacement ? activeX : withSpring(activeX, spring));
    width.set(firstPlacement ? activeWidth : withSpring(activeWidth, spring));
  }, [activeX, activeWidth, x, width]);

  const pill = useAnimatedStyle(() => ({
    width: width.get(),
    transform: [{ translateX: x.get() }],
  }));

  return (
    <View style={[styles.wrap, { paddingBottom: insets.bottom + space.s }]}>
      <View accessibilityRole="tablist" style={styles.bar}>
        <Animated.View style={[styles.pill, pill]} />
        {state.routes.map((route, index) => {
          const focused = route.key === activeKey;
          const label = words[index];
          return (
            <Press
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              onLayout={(event) => {
                const { layout } = event.nativeEvent;
                setLayouts((all) => ({ ...all, [route.key]: layout }));
              }}
              onPress={() => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              }}
              style={styles.tab}>
              <Txt variant="strong" color={focused ? 'ink' : 'text'} maxFontSizeMultiplier={MAX_SCALE} numberOfLines={1} style={{ fontSize }}>
                {label}
              </Txt>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.base, paddingTop: space.s, paddingHorizontal: GUTTER },
  bar: {
    flexDirection: 'row',
    padding: PAD,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  pill: {
    position: 'absolute',
    left: 0,
    top: PAD,
    bottom: PAD,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
  },
  tab: {
    flexGrow: 1,
    minHeight: TOUCH + space.xs,
    // Five words have to share the bar, on narrow phones too.
    paddingHorizontal: TAB_PAD,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
