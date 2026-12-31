import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { Button } from '@/components/Button';
import { Press } from '@/components/Press';
import { RollingNumber } from '@/components/RollingNumber';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Txt } from '@/components/Txt';
import { BmiScale } from '@/features/body/BmiScale';
import { formatBmi } from '@/logic/bmi';
import { formatDay, localDay } from '@/logic/dates';
import type { BmiStandard } from '@/logic/types';
import { formatWeight } from '@/logic/units';
import { useApp } from '@/store/app';
import { useNow } from '@/store/useNow';
import { usePlan } from '@/store/usePlan';
import { colors, radius, space, TOUCH } from '@/theme';

const PAGE = 14;
const STANDARDS: readonly { value: BmiStandard; label: string }[] = [
  { value: 'indian', label: 'Indian bands' },
  { value: 'who', label: 'WHO bands' },
];

export default function Body() {
  const { settings, weights, updateSettings, removeWeight } = useApp();
  const plan = usePlan();
  const today = localDay(useNow());
  const [shown, setShown] = useState(PAGE);
  if (!plan) return null; // the root layout only opens this once a weight exists

  const bmiText = formatBmi(plan.bmi);

  const confirmRemove = (day: string) =>
    Alert.alert('Remove this weight?', `The entry for ${formatDay(day, today)} will be deleted.`, [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          removeWeight(day).catch((error: unknown) => {
            console.error('Could not remove weight', error);
            Alert.alert('That didn’t work', 'The entry is still there. Please try again.');
          });
        },
      },
    ]);

  return (
    <Screen
      title="Body"
      footer={<Button label="Log weight" onPress={() => router.push('/edit/weight')} />}>
      <View style={styles.bmi}>
        <Txt variant="strong" color="muted">
          BMI
        </Txt>
        <RollingNumber
          value={bmiText}
          size={112}
          label={`BMI ${bmiText}${plan.band ? `, ${plan.band.label} range` : ''}`}
        />
        {plan.band ? (
          <>
            <Txt variant="heading">{`${plan.band.label} range`}</Txt>
            <BmiScale
              bmi={plan.bmi}
              standard={settings.bmiStandard}
              activeBand={plan.band.id}
            />
            <Segmented
              label="BMI bands"
              options={STANDARDS}
              value={settings.bmiStandard}
              onChange={(bmiStandard) => {
                updateSettings({ bmiStandard }).catch((error: unknown) =>
                  console.error('Could not save BMI bands', error),
                );
              }}
            />
          </>
        ) : (
          <Txt>Adult ranges don’t apply under 18. A doctor can read this number for your age.</Txt>
        )}
        <Txt variant="small" color="muted">
          BMI is an estimate from height and weight. It can’t tell muscle from fat.
        </Txt>
      </View>

      <View style={styles.log}>
        <Txt variant="heading" accessibilityRole="header">
          Weight log
        </Txt>
        {weights.slice(0, shown).map((entry) => (
          <Animated.View
            key={entry.day}
            entering={FadeIn.duration(200)}
            exiting={FadeOut.duration(150)}
            layout={LinearTransition.duration(200)}
            style={[styles.row, weights.length > 1 && styles.rowWithAction]}>
            <Txt color="muted" style={styles.day}>
              {formatDay(entry.day, today)}
            </Txt>
            <Txt variant="heading">{formatWeight(entry.kg, settings.weightUnit)}</Txt>
            {weights.length > 1 && (
              <Press
                accessibilityLabel={`Remove weight for ${formatDay(entry.day, today)}`}
                onPress={() => confirmRemove(entry.day)}
                style={styles.remove}>
                <Txt variant="small" color="muted">
                  Remove
                </Txt>
              </Press>
            )}
          </Animated.View>
        ))}
        {weights.length === 1 && (
          <Txt color="muted">
            One entry so far. Same time of day, once a week, gives the clearest picture.
          </Txt>
        )}
        {weights.length > shown && (
          <Button kind="quiet" label="Show older" onPress={() => setShown((n) => n + PAGE)} />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bmi: { gap: space.s },
  log: { gap: space.s, paddingTop: space.m },
  row: {
    minHeight: TOUCH + space.s,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    backgroundColor: colors.surface,
    borderRadius: radius.m,
    paddingLeft: space.m + space.xs,
    paddingRight: space.m + space.xs,
  },
  rowWithAction: { paddingRight: space.s },
  day: { flex: 1 },
  remove: { minHeight: TOUCH, minWidth: 64, alignItems: 'center', justifyContent: 'center' },
});
