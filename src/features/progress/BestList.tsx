import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { formatDay } from '@/logic/dates';
import { formatDuration, formatKm } from '@/logic/run';
import { formatWhole } from '@/logic/units';
import type { Bests } from '@/store/useProgress';
import { colors, radius, space, spring, TOUCH, type ColorName } from '@/theme';

/** Bests already cheered since the app opened, so coming back to the tab doesn't repeat it. */
const cheered = new Set<string>();

interface Best {
  name: string;
  value: string;
  unit: string;
  color: ColorName;
  /** The day it happened. */
  day: string;
  isNew: boolean;
  runId?: number;
}

function BestRow({ best, today }: { best: Best; today: string }) {
  const { name, value, unit, color, day, isNew, runId } = best;
  const still = useReducedMotion();
  const pop = useSharedValue(1);
  const id = `${name}:${day}:${value}`;
  useEffect(() => {
    if (!isNew || cheered.has(id)) return;
    cheered.add(id);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (!still) pop.set(withSequence(withTiming(1.06, { duration: 160 }), withSpring(1, spring)));
  }, [id, isNew, pop, still]);
  const popped = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));

  const when = isNew ? 'New today' : formatDay(day, today);
  const content = (
    <>
      <View style={styles.name}>
        <Txt variant="strong">{name}</Txt>
        <Txt variant="small" color={isNew ? 'text' : 'muted'}>
          {when}
        </Txt>
      </View>
      <Txt variant="title" color={color} maxFontSizeMultiplier={1.1} style={styles.value}>
        {value}
      </Txt>
      <Txt variant="strong" maxFontSizeMultiplier={1.3}>
        {unit}
      </Txt>
    </>
  );
  const label = `${name}, ${value} ${unit}, ${when}`;
  return (
    <Animated.View style={popped}>
      {runId === undefined ? (
        <View accessible accessibilityLabel={label} style={styles.row}>
          {content}
        </View>
      ) : (
        <Press
          accessibilityLabel={label}
          accessibilityHint="Opens that run"
          onPress={() => router.push({ pathname: '/run/[id]', params: { id: runId } })}
          style={styles.row}>
          {content}
        </Press>
      )}
    </Animated.View>
  );
}

/** Only what has happened. Nothing is listed as missing. */
export function BestList({ bests, today }: { bests: Bests; today: string }) {
  const { longestRun, fastestKm, mostSteps, streak, hadRuns, hadSteps } = bests;
  const rows: Best[] = [];
  if (longestRun) {
    rows.push({
      name: 'Longest run',
      value: formatKm(longestRun.distanceM),
      unit: 'km',
      color: 'move',
      day: longestRun.day,
      isNew: hadRuns && longestRun.day === today,
      runId: longestRun.id,
    });
  }
  if (fastestKm) {
    rows.push({
      name: 'Fastest km',
      value: formatDuration(fastestKm.fastestKmMs ?? 0),
      unit: 'min',
      color: 'move',
      day: fastestKm.day,
      isNew: hadRuns && fastestKm.day === today,
      runId: fastestKm.id,
    });
  }
  if (mostSteps) {
    rows.push({
      name: 'Most steps',
      value: formatWhole(mostSteps.steps),
      unit: 'steps',
      color: 'move',
      day: mostSteps.day,
      isNew: hadSteps && mostSteps.day === today,
    });
  }
  if (streak) {
    rows.push({
      name: 'Longest streak',
      value: String(streak.length),
      unit: streak.length === 1 ? 'day' : 'days',
      color: 'text',
      day: streak.until,
      isNew: false, // it grows a day at a time, so every day would be news
    });
  }
  if (rows.length === 0) {
    return <Txt color="muted">Your first run or your first day of steps sets the first one.</Txt>;
  }
  return (
    <View style={styles.list}>
      {rows.map((best) => (
        <BestRow key={best.name} best={best} today={today} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.s },
  row: {
    minHeight: TOUCH * 1.6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.m + space.xs,
    paddingVertical: space.s + space.xs,
    borderRadius: radius.m,
    backgroundColor: colors.surface,
  },
  name: { flex: 1 },
  value: { fontSize: 34, lineHeight: 38 },
});
