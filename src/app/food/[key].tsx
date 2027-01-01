import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { RollingNumber } from '@/components/RollingNumber';
import { Screen } from '@/components/Screen';
import { SlabFrame } from '@/components/Slab';
import { StateScreen } from '@/components/StateScreen';
import { Txt } from '@/components/Txt';
import { isMine } from '@/db/foodQueries';
import type { LoggedFood } from '@/db/types';
import { AmountPicker } from '@/features/food/AmountPicker';
import { MealHint } from '@/features/food/MealHint';
import { NutrientSlabs } from '@/features/food/NutrientSlabs';
import { sourceWords } from '@/features/food/words';
import { defaultPortion, foodFromPortion, portionGrams, portionNutrients, refit, type Food } from '@/logic/food';
import { GUESSED } from '@/logic/photoFood';
import { ADULT_AGE } from '@/logic/safety';
import { formatWhole } from '@/logic/units';
import { useApp } from '@/store/app';
import { findFood, useFood, useFoodLoaded } from '@/store/food';
import { usePlan } from '@/store/usePlan';
import { colors, space } from '@/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/food'));

/** One food: pick how much, then log it. With an entry, it changes something already logged. */
export default function FoodPage() {
  const status = useFoodLoaded();
  return status === 'loading' ? (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.text} accessibilityLabel="Opening this food" />
    </View>
  ) : (
    <LoadedFood />
  );
}

function LoadedFood() {
  const params = useLocalSearchParams<{ key: string; entry?: string }>();
  const mine = useFood((state) => state.mine);
  const entries = useFood((state) => state.entries);
  const [entry] = useState(() =>
    params.entry === undefined ? undefined : entries.find(({ id }) => id === Number(params.entry)),
  );
  // A food that was deleted since, or guessed from a photo, can still be changed, from the numbers in its entry.
  const food =
    findFood(params.key, mine) ??
    (entry &&
      foodFromPortion(entry.food, entry.name, entry.portion, entry.nutrients, {
        from: entry.food.startsWith(GUESSED) ? 'ai' : 'you',
      }));

  if (!food || (params.entry !== undefined && !entry)) {
    return (
      <StateScreen
        title="That food isn’t here"
        body="It may have been removed."
        action={{ label: 'Back to food', onPress: close }}
      />
    );
  }
  return <Amount food={food} entry={entry} />;
}

function Amount({ food, entry }: { food: Food; entry?: LoggedFood }) {
  const insets = useSafeAreaInsets();
  const plan = usePlan();
  const diet = useApp((state) => state.profile?.diet ?? 'veg');
  const { recents, favourites, mine, add, change, remove, setFavourite, saveMine, deleteMine } = useFood();
  const [picked, setPortion] = useState(() => {
    const before = entry?.portion ?? recents.find((recent) => recent.food === food.key)?.portion;
    return before ? refit(food, before) : defaultPortion(food);
  });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);

  // Its serving may have been given a new weight since this screen opened.
  const portion = refit(food, picked);
  const nutrients = portionNutrients(food.per100, portion);
  const kcal = formatWhole(nutrients.kcal);
  const favourite = favourites.includes(food.key);
  const own = isMine(food.key) && mine.some(({ key }) => key === food.key);

  const attempt = (action: Promise<unknown>, then?: () => void) => {
    setFailed(false);
    setBusy(true);
    action
      .then(then)
      .catch((error: unknown) => {
        console.error('Could not save food', error);
        setFailed(true);
      })
      .finally(() => setBusy(false));
  };

  const deleteFood = () =>
    Alert.alert('Delete this food?', 'Days you already logged it on stay the same.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => attempt(deleteMine(food.key), close),
      },
    ]);

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <Screen
        title={food.name}
        corner={{ label: 'Cancel', onPress: close }}
        footer={
          <View style={[styles.footer, { paddingBottom: insets.bottom + space.m }]}>
            <AmountPicker servings={food.servings} portion={portion} onChange={setPortion} />
            {failed && (
              <Txt accessibilityLiveRegion="assertive">That didn’t save. Please try again.</Txt>
            )}
            <Button
              label={entry ? 'Save' : 'Add'}
              busy={busy}
              disabled={portion.quantity <= 0}
              onPress={() =>
                attempt(entry ? change(entry.id, food, portion) : add(food, portion), close)
              }
            />
          </View>
        }>
        <View>
          <SlabFrame first tone="food">
            <Txt variant="strong" color="ink">
              Calories, about
            </Txt>
            <RollingNumber value={kcal} size={96} color="ink" label={`About ${kcal} calories`} />
          </SlabFrame>
          <NutrientSlabs nutrients={nutrients} />
        </View>

        {!entry && plan && plan.age >= ADULT_AGE && <MealHint nutrients={nutrients} diet={diet} />}

        <View style={styles.actions}>
          {entry && (
            <Button
              kind="quiet"
              label="Remove from today"
              onPress={() => attempt(remove(entry.id), close)}
            />
          )}
          {food.source.from !== 'ai' && (
            <Button
              kind="quiet"
              label={favourite ? 'Remove from favourites' : 'Keep in favourites'}
              onPress={() => attempt(setFavourite(food.key, !favourite))}
            />
          )}
          {food.source.from === 'ai' && !saved && (
            <Button
              kind="quiet"
              label="Save to your foods"
              onPress={() =>
                attempt(
                  saveMine({ name: food.name, servingG: portionGrams(portion) || 100, per100: food.per100 }),
                  () => setSaved(true),
                )
              }
            />
          )}
          {saved && <Txt accessibilityLiveRegion="polite">Saved. You’ll find it under Your foods.</Txt>}
          {own && (
            <>
              <Button
                kind="quiet"
                label="Change its numbers"
                onPress={() => router.push({ pathname: '/food/new', params: { key: food.key } })}
              />
              <Button kind="quiet" label="Delete this food" onPress={deleteFood} />
            </>
          )}
        </View>

        <Txt variant="small" color="muted">
          {sourceWords(food.source)}
        </Txt>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.base, justifyContent: 'center' },
  screen: { flex: 1 },
  footer: { gap: space.m },
  actions: { gap: space.xs },
});
