import { StyleSheet, View } from 'react-native';

import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { monthGrid, shiftMonth, type Diary, type Flow } from '@/logic/cycle';
import { formatDay } from '@/logic/dates';
import { colors, radius, space, TOUCH } from '@/theme';

import { FLOW_WORDS } from './words';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const CELL = 46;
/** More bleeding, more ink. Size says it, so it never depends on colour. */
const DOT: Record<Flow, number> = { spotting: 30, light: 30, medium: 36, heavy: 42 };

interface Props {
  month: string;
  diary: Diary;
  today: string;
  selected: string;
  likely: { from: string; to: string } | null;
  onMonth: (month: string) => void;
  onDay: (day: string) => void;
}

const monthName = (month: string) => `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

/** A month at a time. The days where the next period may start sit on a quiet band. */
export function Calendar({ month, diary, today, selected, likely, onMonth, onDay }: Props) {
  const last = likely && likely.to > today ? likely.to : today;
  const arrow = (by: 1 | -1) => {
    const to = shiftMonth(month, by);
    const off = by === 1 && to > last.slice(0, 7);
    return (
      <Press
        accessibilityLabel={by === 1 ? 'Next month' : 'Month before'}
        accessibilityState={{ disabled: off }}
        disabled={off}
        onPress={() => onMonth(to)}
        style={styles.arrow}>
        <Txt color={off ? 'line' : 'text'} maxFontSizeMultiplier={1} style={styles.sign}>
          {by === 1 ? '›' : '‹'}
        </Txt>
      </Press>
    );
  };

  const cell = (day: string | null, index: number) => {
    if (day === null) return <View key={index} style={styles.cell} />;
    const entry = diary[day];
    const isLikely = likely !== null && day >= likely.from && day <= likely.to;
    const filled = entry?.flow !== undefined && entry.flow !== 'spotting';
    const symptoms = entry?.symptoms?.length ?? 0;
    const future = day > today;
    const spoken = [
      formatDay(day, today),
      entry?.flow && (filled ? `${FLOW_WORDS[entry.flow].toLowerCase()} bleeding` : 'spotting'),
      symptoms > 0 && `${symptoms} ${symptoms === 1 ? 'symptom' : 'symptoms'}`,
      isLikely && 'next period may start',
    ].filter(Boolean);
    return (
      <Press
        key={day}
        accessibilityLabel={spoken.join(', ')}
        accessibilityState={{ selected: day === selected, disabled: future }}
        disabled={future}
        onPress={() => onDay(day)}
        style={styles.cell}>
        {isLikely && (
          <View
            style={[
              styles.band,
              (day === likely.from || index === 0) && styles.bandStart,
              (day === likely.to || index === 6) && styles.bandEnd,
            ]}
          />
        )}
        {entry?.flow && (
          <View
            style={[
              styles.dot,
              { width: DOT[entry.flow], height: DOT[entry.flow] },
              filled ? styles.filled : styles.ring,
            ]}
          />
        )}
        {day === selected && <View style={styles.selected} />}
        <Txt
          variant={day === today ? 'strong' : 'body'}
          color={filled ? 'ink' : future && !isLikely ? 'muted' : 'text'}
          maxFontSizeMultiplier={1.2}>
          {Number(day.slice(8))}
        </Txt>
        {symptoms > 0 && <View style={[styles.mark, filled && styles.markInk]} />}
      </Press>
    );
  };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        {arrow(-1)}
        <Txt variant="heading" accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.name}>
          {monthName(month)}
        </Txt>
        {arrow(1)}
      </View>
      <View style={styles.row} importantForAccessibility="no-hide-descendants">
        {WEEK.map((name, index) => (
          <View key={index} style={styles.week}>
            <Txt variant="small" color="muted" maxFontSizeMultiplier={1.2}>
              {name}
            </Txt>
          </View>
        ))}
      </View>
      {monthGrid(month).map((row, index) => (
        <View key={index} style={styles.row}>
          {row.map(cell)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, backgroundColor: colors.surface, padding: space.s, paddingBottom: space.m },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: TOUCH + space.s, height: TOUCH + space.s, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, textAlign: 'center' },
  sign: { fontSize: 34, lineHeight: 40 },
  row: { flexDirection: 'row' },
  week: { flex: 1, alignItems: 'center', paddingBottom: space.xs },
  cell: { flex: 1, height: TOUCH, alignItems: 'center', justifyContent: 'center' },
  band: { position: 'absolute', left: 0, right: 0, height: 38, backgroundColor: colors.line },
  bandStart: { borderTopLeftRadius: radius.pill, borderBottomLeftRadius: radius.pill, left: 2 },
  bandEnd: { borderTopRightRadius: radius.pill, borderBottomRightRadius: radius.pill, right: 2 },
  dot: { position: 'absolute', borderRadius: radius.pill },
  filled: { backgroundColor: colors.text },
  ring: { borderWidth: 2, borderColor: colors.text },
  selected: {
    position: 'absolute',
    width: CELL,
    height: CELL,
    borderRadius: radius.m,
    borderWidth: 2,
    borderColor: colors.muted,
  },
  mark: { position: 'absolute', bottom: 7, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.text },
  markInk: { backgroundColor: colors.ink, bottom: 11 },
});
