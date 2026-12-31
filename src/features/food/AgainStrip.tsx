import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, type ViewInstance } from 'react-native';

import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { portionNutrients, portionText, type Food, type Portion } from '@/logic/food';
import { formatWhole } from '@/logic/units';
import type { Spot } from '@/store/food';
import { colors, GUTTER, radius, space, TOUCH } from '@/theme';

interface Item {
  food: Food;
  portion: Portion;
}

interface Props {
  items: readonly Item[];
  onAdd: (item: Item, from?: Spot) => void;
}

function AgainCard({ item, onAdd }: { item: Item; onAdd: Props['onAdd'] }) {
  const card = useRef<ViewInstance>(null);
  const { food, portion } = item;
  const kcal = formatWhole(portionNutrients(food.per100, portion).kcal);
  const amount = portionText(portion);

  const add = () => {
    if (!card.current) return onAdd(item);
    card.current.measureInWindow((x, y, width, height) => onAdd(item, { x, y, width, height }));
  };

  return (
    <View ref={card} collapsable={false}>
      <Press
        accessibilityLabel={`Log ${food.name} again, ${amount}, about ${kcal} calories`}
        onPress={add}
        style={styles.card}>
        <Txt variant="strong" numberOfLines={1} maxFontSizeMultiplier={1.4}>
          {`+ ${food.name}`}
        </Txt>
        <Txt variant="small" color="muted" numberOfLines={1} maxFontSizeMultiplier={1.4}>
          {`${amount}, ${kcal} kcal`}
        </Txt>
      </Press>
    </View>
  );
}

/**
 * What was eaten lately, in the same amounts, under the thumb. One tap logs it.
 *
 * The order stays as it was when this opened. Logging makes a food the latest one, and if it moved
 * to the front straight away, a quick second tap would hit whatever slid into its place.
 */
export function AgainStrip({ items: latest, onAdd }: Props) {
  const [items] = useState(latest);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.strip}
      contentContainerStyle={styles.row}>
      {items.map((item) => (
        <AgainCard key={item.food.key} item={item} onAdd={onAdd} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { marginHorizontal: -GUTTER, flexGrow: 0 },
  row: { gap: space.s, paddingHorizontal: GUTTER },
  card: {
    maxWidth: 240,
    minHeight: TOUCH + space.m,
    justifyContent: 'center',
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderRadius: radius.m,
    backgroundColor: colors.surface,
  },
});
