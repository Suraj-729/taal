import { StyleSheet, View } from 'react-native';

import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { nudge, portionNutrients, portionText } from '@/logic/food';
import type { Guess } from '@/logic/photoFood';
import { formatWhole } from '@/logic/units';
import { colors, radius, space, TOUCH } from '@/theme';

interface Props {
  guess: Guess;
  onChange: (guess: Guess) => void;
  onRemove: () => void;
}

/** One food from a photo: its amount can be changed before it counts. */
export function GuessCard({ guess, onChange, onRemove }: Props) {
  const { food, portion } = guess;
  const { kcal, protein } = portionNutrients(food.per100, portion);
  const amount = portionText(portion);
  const [main = amount, grams] = amount.split(', ');
  const step = (sign: '−' | '+') => (
    <Press
      accessibilityLabel={`${sign === '+' ? 'More' : 'Less'} ${food.name}`}
      onPress={() => onChange({ food, portion: nudge(portion, sign === '+' ? 1 : -1) })}
      style={styles.step}>
      <Txt variant="heading">{sign}</Txt>
    </Press>
  );
  return (
    <View style={styles.card}>
      <View>
        <View style={styles.top}>
          <Txt variant="heading" style={styles.name}>
            {food.name}
          </Txt>
          <Press accessibilityLabel={`Remove ${food.name}`} onPress={onRemove} style={styles.remove}>
            <Txt variant="strong" color="muted">
              Remove
            </Txt>
          </Press>
        </View>
        <Txt>{`About ${formatWhole(kcal)} kcal, ${formatWhole(protein)} g protein`}</Txt>
        {food.source.from === 'ai' && (
          <Txt variant="small" color="muted">
            Not in Taal’s list, so the AI guessed these numbers.
          </Txt>
        )}
      </View>
      <View style={styles.amount}>
        {step('−')}
        <View style={styles.value} accessibilityLiveRegion="polite" accessible accessibilityLabel={amount}>
          <Txt variant="heading">{main}</Txt>
          {grams && (
            <Txt variant="small" color="muted">
              {grams}
            </Txt>
          )}
        </View>
        {step('+')}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: space.m,
    paddingHorizontal: space.m + space.xs,
    paddingTop: space.s,
    paddingBottom: space.m + space.xs,
    borderRadius: radius.l,
    backgroundColor: colors.surface,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  name: { flex: 1 },
  remove: { minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center' },
  amount: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  value: { flex: 1, alignItems: 'center' },
  step: {
    width: 64,
    height: TOUCH,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
