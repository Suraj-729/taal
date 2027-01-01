import * as Haptics from 'expo-haptics';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type ScrollViewInstance,
  StyleSheet,
  View,
  type ViewInstance,
} from 'react-native';

import { Bar } from '@/components/Bar';
import { Button } from '@/components/Button';
import { Press } from '@/components/Press';
import { RollingNumber } from '@/components/RollingNumber';
import { Screen } from '@/components/Screen';
import { SlabFrame } from '@/components/Slab';
import { Txt } from '@/components/Txt';
import type { LoggedFood } from '@/db/types';
import { AfterMeal } from '@/features/food/AfterMeal';
import { AgainStrip } from '@/features/food/AgainStrip';
import { FlyingCard } from '@/features/food/FlyingCard';
import { NutrientSlabs } from '@/features/food/NutrientSlabs';
import { leftToEat } from '@/features/food/words';
import { estimateBodyFat } from '@/logic/bodyFat';
import { addUp, portionText, refit, type Food, type Portion } from '@/logic/food';
import { foodShare, share } from '@/logic/goals';
import { ADULT_AGE } from '@/logic/safety';
import { formatWhole } from '@/logic/units';
import { useApp } from '@/store/app';
import { findFood, useFood, type Spot } from '@/store/food';
import { useDayRefresh } from '@/store/useDayRefresh';
import { usePlan } from '@/store/usePlan';
import { colors, radius, space, TOUCH } from '@/theme';

function EatenRow({ entry }: { entry: LoggedFood }) {
  const amount = portionText(entry.portion);
  const kcal = formatWhole(entry.nutrients.kcal);
  return (
    <Press
      accessibilityLabel={`${entry.name}, ${amount}, about ${kcal} calories`}
      accessibilityHint="Change the amount or remove it"
      onPress={() =>
        router.push({ pathname: '/food/[key]', params: { key: entry.food, entry: entry.id } })
      }
      style={styles.row}>
      <View style={styles.name}>
        <Txt variant="strong">{entry.name}</Txt>
        <Txt variant="small" color="muted">
          {amount}
        </Txt>
      </View>
      <Txt variant="heading">{kcal}</Txt>
    </Press>
  );
}

/** A strong buzz when protein or fibre fills up, once its card has landed. */
function useGoalBuzz(ready: boolean, done: number) {
  const before = useRef<number | null>(null);
  useEffect(() => {
    if (!ready) return;
    if (before.current !== null && done > before.current) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    before.current = done;
  }, [ready, done]);
}

export default function FoodTab() {
  const plan = usePlan();
  const profile = useApp((state) => state.profile);
  const { status, entries, recents, mine, arrivals, add, land, refresh } = useFood();
  const focused = useIsFocused();
  const page = useRef<ScrollViewInstance>(null);
  const total = useRef<ViewInstance>(null);
  const scrolled = useRef(0);
  const [failed, setFailed] = useState(false);
  useDayRefresh();

  // Food still in the air is held back, so the numbers roll when its card reaches them.
  const flying = new Set(arrivals.map(({ id }) => id));
  const eaten = addUp(entries.filter(({ id }) => !flying.has(id)).map((entry) => entry.nutrients));
  const goals = plan?.targets;
  const goalsDone = goals
    ? Number(foodShare(eaten.protein, goals.proteinG) === 1) +
      Number(foodShare(eaten.fibre, goals.fibreG) === 1)
    : 0;
  useGoalBuzz(status === 'ready', goalsDone);

  if (!goals || !profile) return null; // the root layout only opens this once onboarding is done

  const again = recents.flatMap(({ food: key, portion }) => {
    const food = findFood(key, mine);
    return food ? [{ food, portion: refit(food, portion) }] : [];
  });

  const logAgain = ({ food, portion }: { food: Food; portion: Portion }, from?: Spot) => {
    setFailed(false);
    page.current?.scrollTo({ y: 0, animated: true });
    add(food, portion, from).catch((error: unknown) => {
      console.error('Could not log food', error);
      setFailed(true);
    });
  };

  const [first] = arrivals;
  const kcal = formatWhole(eaten.kcal);

  return (
    <View style={styles.page}>
      <Screen
        title="Food"
        scrollRef={page}
        onScrollTo={(y) => {
          scrolled.current = y;
        }}
        footer={
          <View style={styles.footer}>
            {again.length > 0 && (
              <AgainStrip key={focused ? 'open' : 'away'} items={again} onAdd={logAgain} />
            )}
            <View style={styles.adding}>
              <Press
                accessibilityLabel="Add food from a photo"
                onPress={() => router.push('/food/photo')}
                style={styles.camera}>
                <Txt variant="heading">Photo</Txt>
              </Press>
              <View style={styles.main}>
                <Button label="Add food" onPress={() => router.push('/food/add')} />
              </View>
            </View>
          </View>
        }>
        {status === 'error' && (
          <View style={styles.notice}>
            <Txt variant="strong">Your food didn’t load</Txt>
            <Txt>It is still saved on this phone.</Txt>
            <Button kind="quiet" label="Try again" onPress={() => void refresh()} />
          </View>
        )}
        {failed && (
          <Txt accessibilityLiveRegion="assertive">That didn’t save. Please try again.</Txt>
        )}

        <View>
          <SlabFrame first tone="food">
            <Txt variant="strong" color="ink">
              Eaten today, kcal
            </Txt>
            <View ref={total} collapsable={false} style={styles.total}>
              <RollingNumber
                value={kcal}
                size={96}
                color="ink"
                label={`About ${kcal} of ${formatWhole(goals.kcal)} calories eaten`}
              />
            </View>
            <Bar progress={share(eaten.kcal, goals.kcal)} />
            <View style={styles.facts}>
              <Txt color="ink">{`Target ${formatWhole(goals.kcal)}`}</Txt>
              <Txt color="ink">{leftToEat(eaten.kcal, goals.kcal)}</Txt>
            </View>
          </SlabFrame>
          <NutrientSlabs nutrients={eaten} goals={goals} />
        </View>

        {plan.age >= ADULT_AGE && (
          <AfterMeal kg={plan.kg} leanKg={estimateBodyFat({ ...profile, kg: plan.kg, age: plan.age })?.leanKg ?? null} />
        )}

        {status === 'loading' && <ActivityIndicator color={colors.text} style={styles.loading} />}

        {status === 'ready' && entries.length > 0 && (
          <View style={styles.section}>
            <Txt variant="heading" accessibilityRole="header">
              Today
            </Txt>
            <View style={styles.list}>
              {entries.map((entry) => (
                <EatenRow key={entry.id} entry={entry} />
              ))}
            </View>
          </View>
        )}
        {status === 'ready' && entries.length === 0 && (
          <View style={styles.section}>
            <Txt variant="heading">Nothing on the plate yet</Txt>
            <Txt color="muted">
              Add what you eat, roughly is fine. The target moves up when you walk or run.
            </Txt>
          </View>
        )}

        <Txt variant="small" color="muted">
          Food numbers are averages, so every total here is an estimate, not medical advice.
        </Txt>
      </Screen>

      {focused && first && (
        <FlyingCard
          key={first.id}
          name={arrivals.length === 1 ? first.name : `${arrivals.length} foods`}
          kcal={arrivals.reduce((sum, arrival) => sum + arrival.kcal, 0)}
          from={first.from}
          target={total}
          scrolled={scrolled}
          onLand={() => land(useFood.getState().arrivals.map(({ id }) => id))}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  footer: { gap: space.s + space.xs },
  adding: { flexDirection: 'row', gap: space.s },
  camera: {
    minHeight: 68,
    justifyContent: 'center',
    paddingHorizontal: space.l,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
  },
  main: { flex: 1 },
  notice: { borderRadius: radius.l, backgroundColor: colors.raised, padding: space.l, gap: space.xs },
  total: { alignSelf: 'flex-start' },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space.m,
    paddingTop: space.xs,
  },
  loading: { minHeight: 120 },
  section: { gap: space.m },
  list: { gap: space.s },
  row: {
    minHeight: TOUCH * 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingHorizontal: space.m + space.xs,
    paddingVertical: space.m,
    borderRadius: radius.m,
    backgroundColor: colors.surface,
  },
  name: { flex: 1 },
});
