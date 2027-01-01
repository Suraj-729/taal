import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { cycleFacts, type Cycle } from '@/logic/cycle';
import { formatDay } from '@/logic/dates';
import { colors, radius, space, TOUCH } from '@/theme';

const PAGE = 6;
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

interface Props {
  /** Oldest first. */
  cycles: readonly Cycle[];
  today: string;
  onLeaveOut: (start: string, leaveOut: boolean) => void;
}

/** Finished cycles, and a way to take out one that wasn't written down whole. */
export function PastCycles({ cycles, today, onLeaveOut }: Props) {
  const [shown, setShown] = useState(PAGE);
  const facts = cycleFacts(cycles);
  if (cycles.length === 0) return null;
  return (
    <View style={styles.all}>
      <Txt variant="heading" accessibilityRole="header">
        Past cycles
      </Txt>
      {facts && facts.count > 1 && (
        <Txt>{`From ${facts.shortest} to ${facts.longest} days. The middle one is ${facts.typical}.`}</Txt>
      )}
      {[...cycles].reverse().slice(0, shown).map(({ start, length, periodDays, leftOut }) => (
        <View key={start} style={styles.row}>
          <View style={styles.words}>
            <Txt variant="heading" color={leftOut ? 'muted' : 'text'}>
              {days(length)}
            </Txt>
            <Txt variant="small" color="muted">
              {`From ${formatDay(start, today)}, bled ${days(periodDays)}${leftOut ? '. Left out' : ''}`}
            </Txt>
          </View>
          <Press
            accessibilityLabel={`${leftOut ? 'Count' : 'Leave out'} the cycle from ${formatDay(start, today)}`}
            onPress={() => onLeaveOut(start, !leftOut)}
            style={styles.action}>
            <Txt variant="strong" color={leftOut ? 'text' : 'muted'}>
              {leftOut ? 'Count it' : 'Leave out'}
            </Txt>
          </Press>
        </View>
      ))}
      {cycles.length > shown && <Button kind="quiet" label="Show older" onPress={() => setShown((n) => n + PAGE)} />}
      <Txt variant="small" color="muted">
        Forgot to write down a period? Leave that cycle out, so it doesn’t bend the dates.
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space.s },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    borderRadius: radius.m,
    backgroundColor: colors.surface,
    paddingLeft: space.m + space.xs,
    paddingRight: space.s,
    paddingVertical: space.s,
  },
  words: { flex: 1 },
  action: { minHeight: TOUCH, minWidth: 92, alignItems: 'center', justifyContent: 'center' },
});
