import { StyleSheet, View } from 'react-native';

import { Txt } from '@/components/Txt';
import { localDay } from '@/logic/dates';
import type { Nutrients } from '@/logic/food';
import { findPattern, mealsLike, PAIR_WITH, sugarWith } from '@/logic/meal';
import type { Diet } from '@/logic/types';
import { formatWhole } from '@/logic/units';
import { useMeals } from '@/store/meals';
import { useNow } from '@/store/useNow';
import { colors, radius, space } from '@/theme';

import { times } from './mealWords';

/** Sleepy this often is worth a word before eating. */
const WORTH_SAYING = 0.5;

/** Before adding a food: how meals of the size this one would make went earlier. Silent without a reason. */
export function MealHint({ nutrients, diet }: { nutrients: Nutrients; diet: Diet }) {
  const { entries, meals } = useMeals();
  const now = useNow();
  const sugar = sugarWith(nutrients, entries, localDay(now), now.getTime());
  const like = mealsLike(sugar, meals);
  if (!like || like.sleepy / like.total < WORTH_SAYING) return null;
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <Txt variant="strong">{`You were sleepy after ${times(like)} meals of this size`}</Txt>
      <Txt>{`With this, it comes to about ${formatWhole(sugar)} g of sugar.`}</Txt>
      {findPattern(meals).kind === 'bigger' && (
        <Txt>{`A smaller helping with ${PAIR_WITH[diet]} may sit better.`}</Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.l, backgroundColor: colors.raised, padding: space.l, gap: space.xs },
});
