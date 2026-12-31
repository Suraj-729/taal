import { Canvas, Circle, Path } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Easing, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { Txt } from '@/components/Txt';
import { useScrub } from '@/features/charts/useScrub';
import { daysBetween, formatDay } from '@/logic/dates';
import { kgToLb, type WeightUnit } from '@/logic/units';
import { weightAxis, type TrendPoint } from '@/logic/weight';
import { colors, space } from '@/theme';

const HEIGHT = 210;
/** Room for the numbers on the left, and for a dot at either end. */
const LEFT = 44;
const EDGE = 12;
/** The least the chart spans, so ordinary daily wobble stays small. */
const LEAST: Record<WeightUnit, number> = { kg: 2, lb: 5 };

interface Props {
  trend: readonly TrendPoint[];
  unit: WeightUnit;
  today: string;
  selected: number | null;
  onSelect: (index: number | null) => void;
  /** Read out for the whole chart. */
  label: string;
  /** Read out for the picked weigh-in. */
  valueText: string;
}

/** Every weigh-in as a dot, and the 7-day average as the line that matters. */
export function WeightChart(props: Props) {
  const { trend, unit, today, selected, onSelect, label, valueText } = props;
  const [width, setWidth] = useState(0);
  const still = useReducedMotion();
  const drawn = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    drawn.set(withTiming(1, { duration: 700, easing: Easing.inOut(Easing.cubic) }));
  }, [drawn]);

  const show = (kg: number) => (unit === 'kg' ? kg : kgToLb(kg));
  const values = trend.flatMap(({ kg, average }) => [show(kg), show(average)]);
  const axis = weightAxis(values, LEAST[unit]);
  const first = trend[0]?.day ?? today;
  const last = trend.at(-1)?.day ?? today;
  const days = Math.max(1, daysBetween(first, last));

  const inside = Math.max(0, width - LEFT - 2 * EDGE);
  const x = (day: string) => LEFT + EDGE + (daysBetween(first, day) / days) * inside;
  const y = (value: number) =>
    EDGE + (1 - (value - axis.min) / (axis.max - axis.min)) * (HEIGHT - 2 * EDGE);
  const points = trend.map((point) => ({
    x: x(point.day),
    dot: y(show(point.kg)),
    line: y(show(point.average)),
  }));
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.line}`).join('');
  const picked = selected === null ? undefined : points[selected];

  const scrub = useScrub({
    count: trend.length,
    selected,
    onSelect,
    nearest: (at) =>
      points.reduce((best, p, i) => (Math.abs(p.x - at) < Math.abs(points[best]!.x - at) ? i : best), 0),
  });

  return (
    <View>
      <View
        {...scrub}
        accessibilityLabel={label}
        accessibilityValue={{ text: valueText }}
        style={styles.chart}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {axis.ticks.map((tick) => (
          <View key={tick} pointerEvents="none" style={[styles.tick, { top: y(tick) - 10 }]}>
            <Txt variant="small" color="muted" maxFontSizeMultiplier={1.1} style={styles.tickText}>
              {tick}
            </Txt>
            <View style={styles.rule} />
          </View>
        ))}
        {width > 0 && (
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            {picked && (
              <Path
                path={`M${picked.x} ${EDGE}L${picked.x} ${HEIGHT - EDGE}`}
                style="stroke"
                strokeWidth={2}
                color={colors.line}
              />
            )}
            {points.map((p, i) => (
              <Circle key={i} cx={p.x} cy={p.dot} r={points.length > 60 ? 2.5 : 4} color={colors.muted} />
            ))}
            <Path
              path={path}
              end={drawn}
              style="stroke"
              strokeWidth={5}
              strokeCap="round"
              strokeJoin="round"
              color={colors.text}
            />
            {picked && (
              <>
                <Circle cx={picked.x} cy={picked.line} r={9} color={colors.base} />
                <Circle cx={picked.x} cy={picked.line} r={6} color={colors.text} />
              </>
            )}
          </Canvas>
        )}
      </View>
      <View style={styles.dates}>
        <Txt variant="small" color="muted">
          {formatDay(first, today)}
        </Txt>
        <Txt variant="small" color="muted">
          {formatDay(last, today)}
        </Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { height: HEIGHT },
  tick: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
  },
  tickText: { width: LEFT - space.s, textAlign: 'right' },
  rule: { flex: 1, height: 1, backgroundColor: colors.raised },
  dates: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: LEFT,
    paddingTop: space.xs,
  },
});
