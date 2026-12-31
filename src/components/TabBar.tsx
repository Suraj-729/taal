import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutRectangle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, GUTTER, radius, space, spring, TOUCH } from '@/theme';

import { Press } from './Press';
import { Txt } from './Txt';

const PAD = 6;

/** Words instead of icons. The pill stretches and slides to fit whichever word is active. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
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
        {state.routes.map((route) => {
          const focused = route.key === activeKey;
          const label = descriptors[route.key]?.options.title ?? route.name;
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
              <Txt variant="strong" color={focused ? 'ink' : 'text'} maxFontSizeMultiplier={1.3}>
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
    paddingHorizontal: space.m,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
