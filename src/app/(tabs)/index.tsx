import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { EstimateNote, TargetSlabs } from '@/features/today/TargetSlabs';
import { dayPart } from '@/logic/dates';
import { useApp } from '@/store/app';
import { useNow } from '@/store/useNow';
import { usePlan } from '@/store/usePlan';
import { colors, radius, space } from '@/theme';

export default function Today() {
  const profile = useApp((state) => state.profile);
  const weightUnit = useApp((state) => state.settings.weightUnit);
  const plan = usePlan();
  const now = useNow();
  if (!profile || !plan) return null; // the root layout only opens this once both exist

  const lossPaused = profile.goal === 'lose' && plan.lossBlock !== null;

  return (
    <Screen
      title={`${dayPart(now)}, ${profile.name}`}
      corner={{ label: 'Settings', onPress: () => router.push('/settings') }}>
      {lossPaused && (
        <View style={styles.notice}>
          <Txt variant="strong">Your weight-loss goal is paused</Txt>
          <Txt>
            {plan.lossBlock === 'low-bmi'
              ? 'Your BMI is under 18.5, so today’s numbers keep you steady instead.'
              : 'It isn’t offered under 18, so today’s numbers keep you steady instead.'}
          </Txt>
        </View>
      )}
      <Txt color="muted">Your targets for today. Tap one to see the maths.</Txt>
      <TargetSlabs targets={plan.targets} kg={plan.kg} weightUnit={weightUnit} />
      <EstimateNote />
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: {
    borderRadius: radius.l,
    backgroundColor: colors.raised,
    padding: space.l,
    gap: space.xs,
  },
});
