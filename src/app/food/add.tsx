import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, SectionList, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { FOODS } from '@/data/foods';
import { FoodRow } from '@/features/food/FoodRow';
import {
  browseOrder,
  defaultPortion,
  refit,
  searchFoods,
  type Food,
  type Portion,
} from '@/logic/food';
import { formatWhole } from '@/logic/units';
import { useApp } from '@/store/app';
import { findFood, useFood, useFoodLoaded } from '@/store/food';
import { colors, GUTTER, radius, space, TOUCH, type } from '@/theme';

interface Item {
  id: string;
  food: Food;
  portion: Portion;
}

const close = () => (router.canGoBack() ? router.back() : router.replace('/food'));

export default function AddFood() {
  const insets = useSafeAreaInsets();
  const diet = useApp((state) => state.profile?.diet ?? 'veg');
  const { recents, favourites, mine, arrivals, add, remove } = useFood();
  useFoodLoaded();
  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState(false);

  const lastTime = new Map(recents.map(({ food, portion }) => [food, portion]));
  const items = (foods: readonly Food[], section: string): Item[] =>
    foods.map((food) => {
      const before = lastTime.get(food.key);
      return {
        id: `${section}:${food.key}`,
        food,
        portion: before ? refit(food, before) : defaultPortion(food),
      };
    });
  const known = (keys: readonly string[]) =>
    keys.flatMap((key) => {
      const food = findFood(key, mine);
      return food ? [food] : [];
    });

  const typed = query.trim();
  const found = typed === '' ? [] : searchFoods([...mine, ...FOODS], typed, diet);
  const recentOnly = recents.map(({ food }) => food).filter((key) => !favourites.includes(key));
  const sections = (
    typed === ''
      ? [
          { title: 'Favourites', data: items(known(favourites), 'favourite') },
          { title: 'Lately', data: items(known(recentOnly), 'recent') },
          { title: 'Your foods', data: items(mine, 'mine') },
          { title: 'All foods', data: items(browseOrder(FOODS, diet), 'all') },
        ]
      : [{ title: '', data: items(found, 'found') }]
  ).filter(({ data }) => data.length > 0);

  const attempt = (action: Promise<unknown>) => {
    setFailed(false);
    action.catch((error: unknown) => {
      console.error('Could not save food', error);
      setFailed(true);
    });
  };

  const last = arrivals.at(-1);
  const total = arrivals.reduce((sum, arrival) => sum + arrival.kcal, 0);
  const exists = found.some(({ name }) => name.toLowerCase() === typed.toLowerCase());
  const createOwn = () =>
    router.push({ pathname: '/food/new', params: typed === '' || exists ? {} : { name: typed } });

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <View style={[styles.top, { paddingTop: insets.top + space.s }]}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search roti, dahi, egg…"
          placeholderTextColor={colors.muted}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          clearButtonMode="while-editing"
          cursorColor={colors.text}
          selectionColor={colors.line}
          accessibilityLabel="Search foods"
          maxFontSizeMultiplier={1.4}
          style={styles.search}
        />
        <Press accessibilityLabel="Close" onPress={close} style={styles.close}>
          <Txt variant="strong">Close</Txt>
        </Press>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space.xl }]}
        renderSectionHeader={({ section }) =>
          section.title === '' ? null : (
            <Txt variant="heading" accessibilityRole="header" style={styles.header}>
              {section.title}
            </Txt>
          )
        }
        renderItem={({ item: { food, portion } }) => (
          <FoodRow
            food={food}
            portion={portion}
            added={arrivals.filter((arrival) => arrival.food === food.key).length}
            onOpen={() => router.push({ pathname: '/food/[key]', params: { key: food.key } })}
            onAdd={() => attempt(add(food, portion))}
          />
        )}
        ListHeaderComponent={
          typed !== '' && found.length === 0 ? (
            <View style={styles.none} accessibilityLiveRegion="polite">
              <Txt variant="heading">{`No “${typed}” yet`}</Txt>
              <Txt color="muted">
                Try another name for it, or add it yourself from the packet.
              </Txt>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          <View style={styles.own}>
            <Button
              kind="quiet"
              label={typed === '' || exists ? 'Add your own food' : `Add “${typed}” yourself`}
              onPress={createOwn}
            />
          </View>
        }
      />

      {(last !== undefined || failed) && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + space.m }]}>
          {failed && (
            <Txt accessibilityLiveRegion="assertive">That didn’t save. Please try again.</Txt>
          )}
          {last && (
            <>
              <View style={styles.summary} accessibilityLiveRegion="polite">
                <Txt variant="strong" style={styles.count}>
                  {`${arrivals.length} added, about ${formatWhole(total)} kcal`}
                </Txt>
                <Press
                  accessibilityLabel={`Undo ${last.name}`}
                  onPress={() => attempt(remove(last.id))}
                  style={styles.undo}>
                  <Txt variant="strong">Undo</Txt>
                </Press>
              </View>
              <Button label="Done" onPress={close} />
            </>
          )}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.base },
  top: { flexDirection: 'row', gap: space.m, paddingHorizontal: GUTTER, paddingBottom: space.s },
  search: {
    ...type.body,
    lineHeight: undefined,
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    paddingHorizontal: space.m + space.xs,
    paddingVertical: space.s,
    borderRadius: radius.pill,
    color: colors.text,
    backgroundColor: colors.raised,
  },
  close: { minWidth: TOUCH, minHeight: 56, justifyContent: 'center' },
  list: { paddingHorizontal: GUTTER, gap: space.s },
  header: { paddingTop: space.m, paddingBottom: space.xs },
  none: { gap: space.xs, paddingTop: space.l, paddingBottom: space.s },
  own: { paddingTop: space.s },
  footer: {
    gap: space.s,
    paddingHorizontal: GUTTER,
    paddingTop: space.s,
    backgroundColor: colors.base,
  },
  summary: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  count: { flex: 1 },
  undo: { minWidth: TOUCH, minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
