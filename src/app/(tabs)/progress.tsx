import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Button } from '@/components/Button';
import { Press } from '@/components/Press';
import { RollingNumber } from '@/components/RollingNumber';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Txt } from '@/components/Txt';
import { BadgeStrip } from '@/features/badges/BadgeStrip';
import { BarChart } from '@/features/progress/BarChart';
import { BestList } from '@/features/progress/BestList';
import { MetricPicker } from '@/features/progress/MetricPicker';
import { compareText, goalOf, METRIC_WORDS, recordedText } from '@/features/progress/words';
import { formatDay, localDay, startOfDay } from '@/logic/dates';
import { buildSeries, chartDays, compareSeries, type Metric, type Span } from '@/logic/progress';
import { useApp } from '@/store/app';
import { useNow } from '@/store/useNow';
import { useRestTargets } from '@/store/usePlan';
import { useBests, useDayStats } from '@/store/useProgress';
import { colors, fade, GUTTER, radius, space, TOUCH } from '@/theme';

const SPANS: readonly { value: Span; label: string }[] = [
  { value: 7, label: 'Week' },
  { value: 30, label: 'Month' },
];
const NUMBER = 84;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekday = (day: string) => WEEKDAYS[startOfDay(day).getDay()] ?? '';

/** Names under a week of bars. A month only names its ends, or they would run into each other. */
function DayNames({ days, today }: { days: readonly string[]; today: string }) {
  const week = days.length <= 7;
  const named = week ? days : [days[0], days.at(-1)].filter((day) => day !== undefined);
  return (
    <View
      style={[styles.names, !week && styles.ends]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      {named.map((day) => (
        <Txt
          key={day}
          variant="small"
          color="ink"
          maxFontSizeMultiplier={1.1}
          numberOfLines={1}
          style={week && styles.dayName}>
          {day === today ? 'Today' : week ? weekday(day) : formatDay(day, today)}
        </Txt>
      ))}
    </View>
  );
}

export default function Progress() {
  const today = localDay(useNow());
  const settings = useApp((state) => state.settings);
  const rest = useRestTargets();
  const { width } = useWindowDimensions();
  const [metric, setMetric] = useState<Metric>('steps');
  const [span, setSpan] = useState<Span>(7);
  const [back, setBack] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const { status, stats, firstDay, reload } = useDayStats(today, span, back);
  const { status: bestStatus, bests, reload: reloadBests } = useBests(today);

  const { tone, name, unit, format } = METRIC_WORDS[metric];
  const tint = useSharedValue<string>(colors[tone]);
  useEffect(() => {
    tint.set(withTiming(colors[tone], fade));
  }, [tint, tone]);
  const slab = useAnimatedStyle(() => ({ backgroundColor: tint.get() }));

  if (!rest) return null; // the root layout only opens this once onboarding is done

  const days = chartDays(today, span, back);
  const first = days[0] ?? today;
  const last = days.at(-1) ?? today;
  const series = buildSeries(metric, stats, days, today);
  const before = buildSeries(metric, stats, chartDays(today, span, back + 1), today);
  const comparison = compareSeries(metric, series, before);
  const goal = goalOf(metric, settings, rest);

  const day = selected === null ? undefined : days[selected];
  const picked = selected === null ? null : (series.values[selected] ?? null);
  const shown = day !== undefined ? picked : metric === 'run' && series.recorded > 0 ? series.total : series.average;
  const number = shown === null ? '–' : format(shown);
  const heading =
    day !== undefined
      ? day === today
        ? `${name}, today so far`
        : `${name}, ${weekday(day)} ${formatDay(day, today)}`
      : metric === 'run'
        ? 'Running, all together'
        : `${name}, average day`;
  const range = `${formatDay(first, today)} to ${last === today ? 'today' : formatDay(last, today)}`;
  const canGoBack = firstDay !== null && firstDay < first;

  const show = (change: () => void) => {
    setSelected(null);
    change();
  };

  return (
    <Screen title="Progress">
      <Segmented
        label="How long"
        options={SPANS}
        value={span}
        onChange={(next) => show(() => (setSpan(next), setBack(0)))}
      />
      <MetricPicker value={metric} onChange={(next) => show(() => setMetric(next))} />

      {status === 'error' && (
        <View style={styles.notice}>
          <Txt variant="strong">Your days didn’t load</Txt>
          <Txt>They are still saved on this phone.</Txt>
          <Button kind="quiet" label="Try again" onPress={() => void reload()} />
        </View>
      )}

      <View style={styles.block}>
        <Animated.View style={[styles.slab, slab]}>
          <View accessibilityLiveRegion="polite">
            <Txt variant="strong" color="ink">
              {heading}
            </Txt>
            <View style={styles.number}>
              <RollingNumber
                value={number}
                size={NUMBER}
                maxWidth={width - 2 * (GUTTER + space.l) - 84}
                color="ink"
                label={shown === null ? 'Nothing recorded' : `${number} ${unit}`}
              />
              {shown !== null && (
                <Txt variant="heading" color="ink" style={styles.unit} importantForAccessibility="no">
                  {unit}
                </Txt>
              )}
            </View>
          </View>
          <BarChart
            key={`${span}`}
            values={series.values}
            goal={goal?.value ?? null}
            selected={selected}
            onSelect={setSelected}
            label={`${name}, ${range}. ${recordedText(metric, series, span)}.`}
            valueText={day === undefined ? 'Swipe up or down to go through the days' : `${heading}, ${number} ${unit}`}
          />
          <DayNames days={days} today={today} />
          <View style={styles.facts}>
            {goal && <Txt color="ink">{goal.text}</Txt>}
            <Txt color="ink">{recordedText(metric, series, span)}</Txt>
          </View>
          {status === 'loading' && <ActivityIndicator color={colors.ink} style={styles.loading} />}
        </Animated.View>

        <View style={styles.pager}>
          <Press
            accessibilityLabel="Earlier days"
            accessibilityState={{ disabled: !canGoBack }}
            disabled={!canGoBack}
            onPress={() => show(() => setBack(back + 1))}
            style={styles.page}>
            <Txt variant="strong" color={canGoBack ? 'text' : 'line'}>
              Earlier
            </Txt>
          </Press>
          <Txt color="muted" style={styles.range}>
            {range}
          </Txt>
          <Press
            accessibilityLabel="Later days"
            accessibilityState={{ disabled: back === 0 }}
            disabled={back === 0}
            onPress={() => show(() => setBack(back - 1))}
            style={[styles.page, styles.later]}>
            <Txt variant="strong" color={back > 0 ? 'text' : 'line'}>
              Later
            </Txt>
          </Press>
        </View>
        {comparison && <Txt variant="heading">{compareText(metric, comparison, span)}</Txt>}
      </View>

      <View style={styles.bests}>
        <Txt variant="heading" accessibilityRole="header">
          Personal bests
        </Txt>
        {bests && <BestList bests={bests} today={today} />}
        {bestStatus === 'loading' && !bests && <ActivityIndicator color={colors.text} />}
        {bestStatus === 'error' && (
          <Button kind="quiet" label="Bests didn’t load. Try again" onPress={() => void reloadBests()} />
        )}
      </View>
      <View style={styles.bests}>
        <Txt variant="heading" accessibilityRole="header">
          Badges
        </Txt>
        <BadgeStrip />
      </View>
      <Txt variant="small" color="muted">
        Averages leave out days with nothing logged, and today until it is over.
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: { borderRadius: radius.l, backgroundColor: colors.raised, padding: space.l, gap: space.xs },
  block: { gap: space.s },
  slab: { borderRadius: radius.xl, padding: space.l, gap: space.s },
  // A fixed height, so the chart stays put under a finger when a long number has to shrink.
  number: { height: NUMBER * 1.08, flexDirection: 'row', alignItems: 'flex-end', gap: space.s },
  unit: { paddingBottom: 12 },
  names: { flexDirection: 'row', gap: 10 },
  ends: { justifyContent: 'space-between' },
  dayName: { flex: 1, textAlign: 'center', marginHorizontal: -8 },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space.s,
    paddingTop: space.xs,
  },
  loading: { position: 'absolute', top: space.l, right: space.l },
  pager: { flexDirection: 'row', alignItems: 'center' },
  page: { minHeight: TOUCH, minWidth: 72, justifyContent: 'center' },
  later: { alignItems: 'flex-end' },
  range: { flex: 1, textAlign: 'center' },
  bests: { gap: space.m, paddingTop: space.m },
});
