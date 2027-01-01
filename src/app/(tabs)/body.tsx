import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';

import { Button } from '@/components/Button';
import { Press } from '@/components/Press';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { BmiSection } from '@/features/body/BmiSection';
import { BodyFatSection } from '@/features/body/BodyFatSection';
import { WeightTrend } from '@/features/body/WeightTrend';
import { estimateBodyFat } from '@/logic/bodyFat';
import { formatDay, localDay } from '@/logic/dates';
import { formatWeight } from '@/logic/units';
import { useApp } from '@/store/app';
import { useNow } from '@/store/useNow';
import { usePlan } from '@/store/usePlan';
import { colors, radius, space, TOUCH } from '@/theme';

const PAGE = 14;

export default function Body() {
  const { profile, settings, weights, updateSettings, removeWeight } = useApp();
  const plan = usePlan();
  const today = localDay(useNow());
  const [shown, setShown] = useState(PAGE);
  if (!plan || !profile) return null; // the root layout only opens this once a weight exists
  const fat = estimateBodyFat({ ...profile, kg: plan.kg, age: plan.age });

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
      <WeightTrend weights={weights} unit={settings.weightUnit} today={today} />

      <BmiSection
        plan={plan}
        heightCm={profile.heightCm}
        standard={settings.bmiStandard}
        unit={settings.weightUnit}
        onStandard={(bmiStandard) => {
          updateSettings({ bmiStandard }).catch((error: unknown) =>
            console.error('Could not save BMI bands', error),
          );
        }}
      />

      {fat && <BodyFatSection fat={fat} unit={settings.weightUnit} />}
      {(settings.cycleDiary || profile.sex === 'female') && (
        <Button
          kind="quiet"
          label={settings.cycleDiary ? 'Cycle diary' : 'Keep a cycle diary'}
          onPress={() => router.push('/cycle')}
        />
      )}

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
