import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Txt } from '@/components/Txt';
import { FORM_PROBLEMS } from '@/features/food/words';
import {
  FOOD_NAME_MAX,
  formFrom,
  readFoodForm,
  type Basis,
  type FoodForm,
} from '@/logic/food';
import { findFood, useFood, useFoodLoaded } from '@/store/food';
import { colors, radius, space, type } from '@/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/food'));

const BASES: readonly { value: Basis; label: string }[] = [
  { value: '100g', label: 'Per 100 g' },
  { value: 'serving', label: 'Per serving' },
];

interface FieldProps {
  label: string;
  note?: string;
  unit?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
}

function Field({ label, note, unit, value, onChange, maxLength = 7 }: FieldProps) {
  return (
    <View style={styles.field}>
      <View style={styles.label}>
        <Txt variant="strong">{label}</Txt>
        {note && (
          <Txt variant="small" color="muted">
            {note}
          </Txt>
        )}
      </View>
      <View style={unit ? styles.box : styles.wide}>
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType={unit ? 'decimal-pad' : 'default'}
          autoCapitalize={unit ? 'none' : 'sentences'}
          maxLength={maxLength}
          placeholder={unit ? '–' : 'For example, protein bar'}
          placeholderTextColor={colors.muted}
          cursorColor={colors.text}
          selectionColor={colors.line}
          accessibilityLabel={[label, unit, note].filter(Boolean).join(', ')}
          maxFontSizeMultiplier={1.4}
          style={[styles.input, unit !== undefined && styles.number]}
        />
        {unit && <Txt style={styles.unit}>{unit}</Txt>}
      </View>
    </View>
  );
}

const EMPTY: FoodForm = {
  name: '',
  basis: '100g',
  servingG: '',
  kcal: '',
  protein: '',
  carbs: '',
  fat: '',
  fibre: '',
};

/** Add a food from its packet, or change one added before. */
export default function OwnFood() {
  return useFoodLoaded() === 'loading' ? <View style={styles.screen} /> : <OwnFoodForm />;
}

function OwnFoodForm() {
  const params = useLocalSearchParams<{ key?: string; name?: string }>();
  const insets = useSafeAreaInsets();
  const { mine, saveMine } = useFood();
  const [form, setForm] = useState<FoodForm>(() => {
    const before = params.key === undefined ? undefined : findFood(params.key, mine);
    if (before) return formFrom(before);
    const name = (params.name ?? '').slice(0, FOOD_NAME_MAX);
    return { ...EMPTY, name: name.charAt(0).toUpperCase() + name.slice(1) };
  });
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (field: keyof FoodForm) => (value: string) => {
    setProblem(null);
    setForm((current) => ({ ...current, [field]: value }));
  };

  const save = async () => {
    const result = readFoodForm(form);
    if (!result.ok) {
      setProblem(FORM_PROBLEMS[result.problem]);
      return;
    }
    setBusy(true);
    try {
      const { name, servingG, per100 } = result;
      const key = await saveMine({ name, servingG, per100 }, params.key);
      if (params.key === undefined) router.replace({ pathname: '/food/[key]', params: { key } });
      else close();
    } catch (error) {
      console.error('Could not save your food', error);
      setProblem('That didn’t save. Please try again.');
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <Screen
        title={params.key === undefined ? 'Your own food' : 'Change its numbers'}
        corner={{ label: 'Cancel', onPress: close }}
        footer={
          <View style={[styles.footer, { paddingBottom: insets.bottom + space.m }]}>
            {problem && <Txt accessibilityLiveRegion="assertive">{problem}</Txt>}
            <Button label="Save" busy={busy} onPress={() => void save()} />
          </View>
        }>
        <Txt color="muted">Copy the numbers from the packet.</Txt>
        <Field label="Name" value={form.name} onChange={set('name')} maxLength={FOOD_NAME_MAX} />
        <Field label="One serving" unit="g" value={form.servingG} onChange={set('servingG')} />
        <View style={styles.basis}>
          <Txt variant="heading" accessibilityRole="header">
            What’s in it
          </Txt>
          <Segmented
            label="The numbers are"
            options={BASES}
            value={form.basis}
            onChange={(basis) => set('basis')(basis)}
          />
        </View>
        <Field label="Calories" unit="kcal" value={form.kcal} onChange={set('kcal')} />
        <Field label="Protein" unit="g" value={form.protein} onChange={set('protein')} />
        <Field label="Carbs" unit="g" value={form.carbs} onChange={set('carbs')} />
        <Field label="Fat" unit="g" value={form.fat} onChange={set('fat')} />
        <Field
          label="Fibre"
          note="Leave empty if it isn’t listed"
          unit="g"
          value={form.fibre}
          onChange={set('fibre')}
        />
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.base },
  footer: { gap: space.s },
  basis: { gap: space.m },
  field: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s },
  label: { flexGrow: 1, flexShrink: 1, flexBasis: 120 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 168,
    borderRadius: radius.m,
    backgroundColor: colors.raised,
    paddingRight: space.m,
  },
  wide: { width: '100%', borderRadius: radius.m, backgroundColor: colors.raised },
  input: {
    ...type.strong,
    lineHeight: undefined,
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    color: colors.text,
  },
  number: { textAlign: 'right' },
  unit: { minWidth: 34 },
});
