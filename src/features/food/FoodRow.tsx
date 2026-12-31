import { StyleSheet, View } from 'react-native';

import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { portionNutrients, portionText, type Food, type Portion } from '@/logic/food';
import { formatWhole } from '@/logic/units';
import { colors, radius, space, TOUCH } from '@/theme';

interface Props {
  food: Food;
  portion: Portion;
  /** How many times it was added on this visit. */
  added: number;
  onOpen: () => void;
  onAdd: () => void;
}

/** Tap the row to pick an amount, or + to log the amount it shows. */
export function FoodRow({ food, portion, added, onOpen, onAdd }: Props) {
  const { kcal, protein } = portionNutrients(food.per100, portion);
  const amount = portionText(portion);
  const energy = `${formatWhole(kcal)} kcal`;
  const grams = `${formatWhole(protein)} g protein`;
  return (
    <View style={styles.row}>
      <Press
        accessibilityLabel={`${food.name}, ${amount}, about ${energy}, ${grams}`}
        accessibilityHint="Opens it to change the amount"
        onPress={onOpen}
        style={styles.food}>
        <Txt variant="strong">{food.name}</Txt>
        <Txt variant="small" color="muted">
          {amount}
        </Txt>
        <Txt variant="small">{`${energy}, ${grams}`}</Txt>
      </Press>
      <Press
        accessibilityLabel={`Add ${food.name}, ${amount}`}
        accessibilityValue={added > 0 ? { text: `Added ${added}` } : undefined}
        onPress={onAdd}
        style={[styles.add, added > 0 && styles.added]}>
        <Txt variant="heading" color={added > 0 ? 'ink' : 'text'} maxFontSizeMultiplier={1.2}>
          {added > 0 ? `+${added}` : '+'}
        </Txt>
      </Press>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.m,
    backgroundColor: colors.surface,
    paddingRight: space.s + space.xs,
  },
  food: { flex: 1, minHeight: TOUCH * 1.75, justifyContent: 'center', padding: space.m },
  add: {
    minWidth: TOUCH + space.s,
    minHeight: TOUCH + space.s,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.raised,
  },
  added: { backgroundColor: colors.text },
});
