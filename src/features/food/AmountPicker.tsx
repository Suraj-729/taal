import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Press } from '@/components/Press';
import { RollingNumber } from '@/components/RollingNumber';
import { Segmented } from '@/components/Segmented';
import { Txt } from '@/components/Txt';
import {
  formatAmount,
  GRAMS,
  GRAMS_MAX,
  isGrams,
  nudge,
  plural,
  portionGrams,
  portionText,
  readNumber,
  switchServing,
  type Portion,
  type Serving,
} from '@/logic/food';
import { colors, fonts, radius, space } from '@/theme';

interface Props {
  servings: readonly Serving[];
  portion: Portion;
  /** A quantity of 0 means the typed weight isn't a number yet. */
  onChange: (portion: Portion) => void;
}

/** "medium banana" is just "medium" here, since the food's name is already on screen. */
const sizeOf = (name: string) => /^(small|medium|large) /.exec(name)?.[1];

function choiceLabel({ name }: Serving): string {
  if (name === GRAMS.name) return 'Grams';
  const short = sizeOf(name) ?? name;
  return short.charAt(0).toUpperCase() + short.slice(1);
}

/** Count servings, or type a weight. It sits at the bottom of the screen, under the thumb. */
export function AmountPicker({ servings, portion, onChange }: Props) {
  const [typed, setTyped] = useState<string | null>(null);
  const weighing = isGrams(portion.serving);
  const options = [...servings, GRAMS];
  const change = (next: Portion) => {
    setTyped(null);
    onChange(next);
  };

  const step = (sign: '−' | '+') => (
    <Press
      accessibilityLabel={sign === '+' ? 'More' : 'Less'}
      onPress={() => change(nudge(portion, sign === '+' ? 1 : -1))}
      style={styles.step}>
      <Txt variant="title" maxFontSizeMultiplier={1}>
        {sign}
      </Txt>
    </Press>
  );

  return (
    <View style={styles.picker}>
      <Segmented
        label="Measure in"
        options={options.map((serving) => ({ value: serving.name, label: choiceLabel(serving) }))}
        value={portion.serving.name}
        onChange={(name) => {
          const serving = options.find((option) => option.name === name);
          if (serving) change(switchServing(portion, serving));
        }}
      />
      <View style={styles.row}>
        {step('−')}
        <View style={styles.amount} accessibilityLiveRegion="polite">
          {weighing ? (
            <TextInput
              value={typed ?? formatAmount(portion.quantity)}
              onChangeText={(text) => {
                setTyped(text);
                const grams = readNumber(text);
                const usable = grams !== null && grams > 0 && grams <= GRAMS_MAX;
                onChange({ ...portion, quantity: usable ? grams : 0 });
              }}
              keyboardType="decimal-pad"
              maxLength={6}
              selectTextOnFocus
              cursorColor={colors.text}
              selectionColor={colors.line}
              accessibilityLabel="Weight in grams"
              allowFontScaling={false}
              style={styles.input}
            />
          ) : (
            <RollingNumber
              value={formatAmount(portion.quantity)}
              size={56}
              label={portionText(portion)}
            />
          )}
          <Txt color="muted" style={styles.center} importantForAccessibility="no">
            {weighing
              ? 'grams, tap to type'
              : `${sizeOf(portion.serving.name) ?? plural(portion.serving.name, portion.quantity)}, ${formatAmount(portionGrams(portion))} g`}
          </Txt>
        </View>
        {step('+')}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space.m },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  step: {
    width: 76,
    height: 76,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amount: { flex: 1, alignItems: 'center' },
  input: {
    height: 60,
    width: '100%',
    padding: 0,
    textAlign: 'center',
    includeFontPadding: false,
    fontFamily: fonts.heavy,
    fontSize: 52,
    color: colors.text,
  },
  center: { textAlign: 'center' },
});
