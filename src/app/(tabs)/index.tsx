import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type ScrollViewInstance, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { Blob } from '@/features/blob/Blob';
import { blobMood, streakText } from '@/features/today/mood';
import { StepsSlab } from '@/features/today/StepsSlab';
import { EstimateNote, TargetSlabs } from '@/features/today/TargetSlabs';
import { WaterSlab } from '@/features/today/WaterSlab';
import { dayPart } from '@/logic/dates';
import { addUp } from '@/logic/food';
import { goalProgress } from '@/logic/goals';
import { useApp } from '@/store/app';
import { useDay } from '@/store/day';
import { useFood } from '@/store/food';
import { useDayRefresh } from '@/store/useDayRefresh';
import { useNow } from '@/store/useNow';
import { usePlan } from '@/store/usePlan';
import { colors, GUTTER, radius, space } from '@/theme';

/** Space left above the water when a reminder scrolls to it. */
const WATER_HEADROOM = 120;

export default function Today() {
  const profile = useApp((state) => state.profile);
  const settings = useApp((state) => state.settings);
  const day = useDay();
  const food = useFood();
  const plan = usePlan();
  const now = useNow();
  const scroll = useRef<ScrollViewInstance>(null);
  const [waterFailed, setWaterFailed] = useState(false);
  const [slabsAt, setSlabsAt] = useState<number | null>(null);
  const [waterAt, setWaterAt] = useState<number | null>(null);
  const { show } = useLocalSearchParams<{ show?: string }>();
  useDayRefresh();

  const { celebrate } = day;
  const onCelebrate = useCallback(() => {
    // The last glass is logged further down the page. Bring the blob back into view.
    scroll.current?.scrollTo({ y: 0, animated: true });
    celebrate().catch((error: unknown) => console.error('Could not save the celebration', error));
  }, [celebrate]);

  // A water reminder opens right at the glasses.
  useEffect(() => {
    if (show !== 'water' || slabsAt === null || waterAt === null) return;
    scroll.current?.scrollTo({ y: slabsAt + waterAt - WATER_HEADROOM, animated: true });
    router.setParams({ show: undefined });
  }, [show, slabsAt, waterAt]);

  if (!profile || !plan) return null; // the root layout only opens this once both exist

  const eaten = addUp(food.entries.map((entry) => entry.nutrients));
  const progress = goalProgress(
    { steps: day.steps, waterMl: day.waterMl, protein: eaten.protein, fibre: eaten.fibre },
    { ...settings, proteinG: plan.targets.proteinG, fibreG: plan.targets.fibreG },
  );
  const loaded = day.loaded && food.status === 'ready';
  const mood = blobMood(progress);
  const lossPaused = profile.goal === 'lose' && plan.lossBlock !== null;

  const water = (action: () => Promise<void>) => () => {
    setWaterFailed(false);
    action().catch((error: unknown) => {
      console.error('Could not save water', error);
      setWaterFailed(true);
    });
  };

  return (
    <Screen
      scrollRef={scroll}
      title={`${dayPart(now)}, ${profile.name}`}
      corner={{ label: 'Settings', onPress: () => router.push('/settings') }}>
      <View style={styles.blob}>
        <Blob
          progress={progress}
          celebrating={loaded && progress.allDone && !day.celebrated}
          onCelebrate={onCelebrate}
          label={`Your blob. ${mood} Today’s goals are ${Math.round(progress.overall * 100)} percent done.`}
        />
      </View>
      <View style={styles.mood}>
        <Txt variant="heading">{mood}</Txt>
        <Txt color="muted">{streakText(day.streak)}</Txt>
      </View>

      <View onLayout={(event) => setSlabsAt(event.nativeEvent.layout.y)}>
        <StepsSlab
          status={day.stepStatus}
          steps={day.steps}
          goal={settings.stepGoal}
          progress={progress.steps}
          activeKcal={plan.walkKcal + plan.runKcal}
          onAllow={() => void day.allowSteps()}
          onRetry={() => void day.refresh()}
        />
        <View onLayout={(event) => setWaterAt(event.nativeEvent.layout.y)}>
          <WaterSlab
            waterMl={day.waterMl}
            goalMl={settings.waterGoalMl}
            failed={waterFailed}
            onDrink={water(day.drinkGlass)}
            onUndo={water(day.undoGlass)}
          />
        </View>
      </View>

      <View style={styles.eat}>
        <Txt variant="heading" accessibilityRole="header">
          Food today
        </Txt>
        <Txt color="muted">Tap one to see where its target comes from.</Txt>
      </View>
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
      {food.status === 'error' && (
        <View style={styles.notice}>
          <Txt variant="strong">Your food didn’t load</Txt>
          <Txt>It is still saved on this phone.</Txt>
          <Button kind="quiet" label="Try again" onPress={() => void food.refresh()} />
        </View>
      )}
      <TargetSlabs
        targets={plan.targets}
        kg={plan.kg}
        weightUnit={settings.weightUnit}
        runKcal={plan.runKcal}
        eaten={eaten}
      />
      <Button label="Log food" onPress={() => router.navigate('/food')} />
      <EstimateNote />
    </Screen>
  );
}

const styles = StyleSheet.create({
  // Full width, and tucked up under the greeting, because the blob needs headroom to grow and burst.
  blob: { marginHorizontal: -GUTTER, marginTop: -62 },
  mood: { gap: space.xs, marginTop: -space.s },
  eat: { gap: space.xs, paddingTop: space.m },
  notice: {
    borderRadius: radius.l,
    backgroundColor: colors.raised,
    padding: space.l,
    gap: space.xs,
  },
});
