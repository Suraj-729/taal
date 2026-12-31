import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RollingNumber } from '@/components/RollingNumber';
import { Segmented } from '@/components/Segmented';
import { Txt } from '@/components/Txt';
import type { WeightEntry } from '@/db/types';
import { formatDay, shiftDay } from '@/logic/dates';
import { isFastLoss } from '@/logic/safety';
import { formatWeight, kgToLb, type WeightUnit } from '@/logic/units';
import { weeklyRate, weightChange, weightTrend, type TrendPoint, type WeightChange } from '@/logic/weight';
import { space } from '@/theme';

import { WeightChart } from './WeightChart';

type Range = 30 | 90 | 0;
const RANGES: readonly { value: Range; label: string }[] = [
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 0, label: 'All' },
];

const within = (trend: readonly TrendPoint[], range: Range, today: string) =>
  range === 0 ? trend : trend.filter(({ day }) => day > shiftDay(today, -range));

const amount = (kg: number, unit: WeightUnit) =>
  unit === 'kg' ? `${Math.abs(kg).toFixed(1)} kg` : `${Math.abs(kgToLb(kg)).toFixed(1)} lb`;

/** Says which way it went and by how much. Never whether that is good. */
function changeWords(change: WeightChange, unit: WeightUnit, since: string): string {
  const size = amount(change.kg, unit);
  if (size.startsWith('0.0')) return `The same as on ${since}`;
  return `${size} ${change.kg < 0 ? 'less' : 'more'} than on ${since}`;
}

interface Props {
  weights: readonly WeightEntry[];
  unit: WeightUnit;
  today: string;
}

/** The smoothed weight, big, and the line it makes. */
export function WeightTrend({ weights, unit, today }: Props) {
  const all = weightTrend(weights);
  // Open on the shortest range that has a line to show.
  const [range, setRange] = useState<Range>(
    () => RANGES.find(({ value }) => within(all, value, today).length > 1)?.value ?? 30,
  );
  const [selected, setSelected] = useState<number | null>(null);

  const trend = within(all, range, today);
  const latest = all.at(-1);
  if (!latest) return null; // onboarding saves the first weight

  const point = selected === null ? undefined : trend[selected];
  const average = (point ?? latest).average;
  const value = unit === 'kg' ? average.toFixed(1) : String(Math.round(kgToLb(average)));
  const change = weightChange(trend);
  const first = trend[0];
  const single = all.length === 1;

  const caption = point
    ? `Weighed ${formatWeight(point.kg, unit)} on ${formatDay(point.day, today)}`
    : change && first
      ? changeWords(change, unit, formatDay(first.day, today))
      : single
        ? 'Weigh in again another day and your line starts here.'
        : 'Not enough weigh-ins in this stretch for a line.';

  return (
    <View style={styles.all}>
      <View>
        <Txt variant="strong" color="muted">
          {single ? 'Weight' : 'Weight, 7-day average'}
        </Txt>
        <View style={styles.number}>
          <RollingNumber
            value={value}
            size={104}
            label={`${value} ${unit === 'kg' ? 'kilograms' : 'pounds'}${single ? '' : ', average of 7 days'}`}
          />
          <Txt variant="heading" color="muted" style={styles.unit} importantForAccessibility="no">
            {unit}
          </Txt>
        </View>
        <Txt accessibilityLiveRegion="polite">{caption}</Txt>
      </View>

      {trend.length > 1 && (
        <WeightChart
          key={`${range}-${trend.length}`}
          trend={trend}
          unit={unit}
          today={today}
          selected={selected}
          onSelect={setSelected}
          label={`Weight chart, ${trend.length} weigh-ins. ${caption}`}
          valueText={point ? `${caption}, average ${value}` : 'Swipe up or down to go through the days'}
        />
      )}
      {!single && (
        <Segmented
          label="How far back"
          options={RANGES}
          value={range}
          onChange={(next) => {
            setSelected(null);
            setRange(next);
          }}
        />
      )}
      {isFastLoss(weeklyRate(all, today)) && (
        <Txt color="muted">
          Your average has come down by more than 1 kg a week lately. If you weren’t trying to lose
          weight, or you feel unwell, it’s worth seeing a doctor.
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space.m },
  number: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s },
  unit: { paddingBottom: 16 },
});
