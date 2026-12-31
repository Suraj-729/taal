import * as Haptics from 'expo-haptics';
import { memo, useRef, useState } from 'react';
import { StyleSheet, View, type FlatList } from 'react-native';
import Animated, {
  useAnimatedScrollHandler,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, radius, space, TOUCH } from '@/theme';

import { Press } from './Press';
import { Txt } from './Txt';

const TICK = 12;

export interface RulerScale {
  min: number;
  max: number;
  step: number;
  /** A tall, labelled tick every this many steps. */
  majorEvery: number;
  tickLabel: (value: number) => string;
}

interface Props {
  scale: RulerScale;
  value: number;
  onChange: (value: number) => void;
  /** What is being set, for screen readers. */
  label: string;
  valueText: string;
}

const Tick = memo(function Tick({ major, text }: { major: boolean; text: string | null }) {
  return (
    <View style={styles.tick}>
      <View style={[styles.mark, major && styles.markMajor]} />
      {text !== null && (
        <View style={styles.tickLabel}>
          <Txt variant="small" color="muted" maxFontSizeMultiplier={1.2}>
            {text}
          </Txt>
        </View>
      )}
    </View>
  );
});

/**
 * A ruler you drag past a fixed needle. The scroll position is the only source of truth:
 * the + and - buttons move the ruler, and the ruler reports the value.
 */
export function Ruler({ scale, value, onChange, label, valueText }: Props) {
  const { min, max, step, majorEvery, tickLabel } = scale;
  const count = Math.round((max - min) / step) + 1;
  const toIndex = (v: number) => Math.min(count - 1, Math.max(0, Math.round((v - min) / step)));

  const reducedMotion = useReducedMotion();
  const list = useRef<FlatList<number>>(null);
  const [startIndex] = useState(() => toIndex(value));
  const target = useRef(startIndex);
  const lastIndex = useSharedValue(startIndex);
  // Ignore the scroll events the list sends while it is first placing itself.
  const touched = useSharedValue(false);
  const [width, setWidth] = useState(0);
  const [indexes] = useState(() => Array.from({ length: count }, (_, index) => index));

  const report = (index: number) => {
    void Haptics.selectionAsync();
    onChange(min + index * step);
  };
  const setTarget = (index: number) => {
    target.current = index;
  };

  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: () => {
      touched.set(true);
    },
    onScroll: (event) => {
      if (!touched.get()) return;
      const index = Math.min(count - 1, Math.max(0, Math.round(event.contentOffset.x / TICK)));
      if (index !== lastIndex.get()) {
        lastIndex.set(index);
        scheduleOnRN(report, index);
      }
    },
    onEndDrag: () => scheduleOnRN(setTarget, lastIndex.get()),
    onMomentumEnd: () => scheduleOnRN(setTarget, lastIndex.get()),
  });

  const nudge = (by: number) => {
    const next = Math.min(count - 1, Math.max(0, target.current + by));
    target.current = next;
    touched.set(true);
    list.current?.scrollToOffset({ offset: next * TICK, animated: !reducedMotion });
  };

  return (
    <View style={styles.wrap}>
      <View
        style={styles.track}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: valueText }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) =>
          nudge(event.nativeEvent.actionName === 'increment' ? 1 : -1)
        }>
        {width > 0 && (
          <Animated.FlatList
            ref={list}
            horizontal
            data={indexes}
            keyExtractor={String}
            renderItem={({ item }) => {
              const major = item % majorEvery === 0;
              return <Tick major={major} text={major ? tickLabel(min + item * step) : null} />;
            }}
            getItemLayout={(_, index) => ({ length: TICK, offset: TICK * index, index })}
            initialScrollIndex={startIndex}
            initialNumToRender={60}
            windowSize={5}
            contentContainerStyle={{ paddingHorizontal: (width - TICK) / 2 }}
            showsHorizontalScrollIndicator={false}
            snapToInterval={TICK}
            decelerationRate="fast"
            scrollEventThrottle={16}
            onScroll={onScroll}
          />
        )}
        <View pointerEvents="none" style={styles.needle} />
      </View>
      <View style={styles.nudges}>
        <Press accessibilityLabel={`Lower ${label}`} onPress={() => nudge(-1)} style={styles.nudge}>
          <Txt variant="title">−</Txt>
        </Press>
        <Press accessibilityLabel={`Raise ${label}`} onPress={() => nudge(1)} style={styles.nudge}>
          <Txt variant="title">+</Txt>
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.m },
  track: { height: 112, backgroundColor: colors.surface, borderRadius: radius.l, overflow: 'hidden' },
  tick: { width: TICK, height: 112, alignItems: 'center', paddingTop: space.m },
  mark: { width: 3, height: 22, borderRadius: 2, backgroundColor: colors.line },
  markMajor: { height: 40, backgroundColor: colors.muted },
  tickLabel: { position: 'absolute', top: 70, width: 60, alignItems: 'center' },
  needle: {
    position: 'absolute',
    alignSelf: 'center',
    top: 8,
    width: 8,
    height: 58,
    borderRadius: 4,
    backgroundColor: colors.text,
  },
  nudges: { flexDirection: 'row', justifyContent: 'center', gap: space.m },
  nudge: {
    minWidth: TOUCH + 48,
    minHeight: TOUCH + 12,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
