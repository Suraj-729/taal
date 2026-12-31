import { StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';

import { Choice } from '@/components/Choice';
import { RollingNumber } from '@/components/RollingNumber';
import { Ruler, type RulerScale } from '@/components/Ruler';
import { Segmented } from '@/components/Segmented';
import { Txt } from '@/components/Txt';
import type { HeightUnit, WeightUnit } from '@/logic/units';
import { colors, GUTTER, radius, space, type } from '@/theme';

import { LOSS_BLOCK_COPY, QUESTION_COPY } from './copy';
import { draftLossBlock, NAME_MAX, type Draft, type Field } from './draft';
import { AGE_SCALE, HEIGHT_SCALES, WEIGHT_SCALES } from './scales';

interface Props {
  field: Field;
  draft: Draft;
  onChange: (patch: Partial<Draft>) => void;
  onSubmit?: () => void;
}

const HEIGHT_UNITS: readonly { value: HeightUnit; label: string }[] = [
  { value: 'cm', label: 'cm' },
  { value: 'ft', label: 'ft & in' },
];
const WEIGHT_UNITS: readonly { value: WeightUnit; label: string }[] = [
  { value: 'kg', label: 'kg' },
  { value: 'lb', label: 'lb' },
];

/** Below this height the big number shrinks so the + and - buttons stay on screen. */
const SHORT_SCREEN = 720;

interface DialProps {
  scale: RulerScale;
  value: number;
  onChange: (value: number) => void;
  label: string;
  display: string;
  suffix: string;
  spoken: string;
}

function Dial({ scale, value, onChange, label, display, suffix, spoken }: DialProps) {
  const { width, height, fontScale } = useWindowDimensions();
  const suffixRoom = suffix === '' ? 0 : 72 * Math.min(fontScale, 1.4);
  return (
    <View style={styles.dial}>
      <View style={styles.dialNumber}>
        <RollingNumber
          value={display}
          size={height < SHORT_SCREEN ? 80 : 120}
          maxWidth={width - GUTTER * 2 - suffixRoom}
          label={spoken}
        />
        {suffix !== '' && (
          <View style={styles.dialSuffix}>
            <Txt variant="heading" color="muted">
              {suffix}
            </Txt>
          </View>
        )}
      </View>
      <Ruler scale={scale} value={value} onChange={onChange} label={label} valueText={spoken} />
    </View>
  );
}

function Control({ field, draft, onChange, onSubmit }: Props) {
  switch (field) {
    case 'name':
      return (
        <TextInput
          value={draft.name}
          onChangeText={(name) => onChange({ name })}
          onSubmitEditing={onSubmit}
          autoFocus
          autoCapitalize="words"
          autoComplete="name-given"
          autoCorrect={false}
          maxLength={NAME_MAX}
          returnKeyType="next"
          placeholder="Your name"
          placeholderTextColor={colors.muted}
          cursorColor={colors.text}
          selectionColor={colors.line}
          accessibilityLabel="Your name"
          maxFontSizeMultiplier={1.25}
          style={styles.input}
        />
      );

    case 'age':
      return (
        <Dial
          scale={AGE_SCALE}
          value={draft.age}
          onChange={(age) => onChange({ age })}
          label="age"
          display={String(draft.age)}
          suffix="years"
          spoken={`${draft.age} years`}
        />
      );

    case 'height': {
      const unit = HEIGHT_SCALES[draft.heightUnit];
      const value = unit.fromMetric(draft.heightCm);
      return (
        <View style={styles.stack}>
          <Segmented
            label="Height unit"
            options={HEIGHT_UNITS}
            value={draft.heightUnit}
            onChange={(heightUnit) => onChange({ heightUnit })}
          />
          <Dial
            key={draft.heightUnit}
            scale={unit.scale}
            value={value}
            onChange={(next) => onChange({ heightCm: unit.toMetric(next) })}
            label="height"
            display={unit.display(value)}
            suffix={unit.suffix}
            spoken={unit.spoken(value)}
          />
        </View>
      );
    }

    case 'weight': {
      const unit = WEIGHT_SCALES[draft.weightUnit];
      const value = unit.fromMetric(draft.kg);
      return (
        <View style={styles.stack}>
          <Segmented
            label="Weight unit"
            options={WEIGHT_UNITS}
            value={draft.weightUnit}
            onChange={(weightUnit) => onChange({ weightUnit })}
          />
          <Dial
            key={draft.weightUnit}
            scale={unit.scale}
            value={value}
            onChange={(next) => onChange({ kg: unit.toMetric(next) })}
            label="weight"
            display={unit.display(value)}
            suffix={unit.suffix}
            spoken={unit.spoken(value)}
          />
        </View>
      );
    }

    case 'sex':
      return (
        <View accessibilityRole="radiogroup" style={styles.choices}>
          <Choice
            title="Male"
            selected={draft.sex === 'male'}
            onPress={() => onChange({ sex: 'male' })}
          />
          <Choice
            title="Female"
            selected={draft.sex === 'female'}
            onPress={() => onChange({ sex: 'female' })}
          />
        </View>
      );

    case 'activity':
      return (
        <View accessibilityRole="radiogroup" style={styles.choices}>
          <Choice
            title="Everyday stuff"
            detail="Work, chores, some walking"
            selected={draft.activity === 'light'}
            onPress={() => onChange({ activity: 'light' })}
          />
          <Choice
            title="I run most weeks"
            detail="More protein, to help you recover"
            selected={draft.activity === 'runner'}
            onPress={() => onChange({ activity: 'runner' })}
          />
          <Choice
            title="I lift"
            detail="The most protein, for strength training"
            selected={draft.activity === 'strength'}
            onPress={() => onChange({ activity: 'strength' })}
          />
        </View>
      );

    case 'goal': {
      const block = draftLossBlock(draft);
      return (
        <View accessibilityRole="radiogroup" style={styles.choices}>
          <Choice
            title="Lose weight"
            detail="Slowly: half a kilo a week at most"
            blockedReason={block ? LOSS_BLOCK_COPY[block] : undefined}
            selected={draft.goal === 'lose' && block === null}
            onPress={() => onChange({ goal: 'lose' })}
          />
          <Choice
            title="Stay steady"
            detail="Eat about what you burn"
            selected={draft.goal === 'maintain'}
            onPress={() => onChange({ goal: 'maintain' })}
          />
          <Choice
            title="Gain weight"
            detail="About a quarter kilo a week"
            selected={draft.goal === 'gain'}
            onPress={() => onChange({ goal: 'gain' })}
          />
        </View>
      );
    }

    case 'diet':
      return (
        <View accessibilityRole="radiogroup" style={styles.choices}>
          <Choice
            title="Veg"
            detail="Dal, paneer, curd, soya and friends"
            selected={draft.diet === 'veg'}
            onPress={() => onChange({ diet: 'veg' })}
          />
          <Choice
            title="Non-veg"
            detail="All of that, plus egg, chicken and fish"
            selected={draft.diet === 'nonveg'}
            onPress={() => onChange({ diet: 'nonveg' })}
          />
        </View>
      );
  }
}

/** One question: the title at the top, the control down where a thumb can reach it. */
export function Question(props: Props) {
  const { title, hint } = QUESTION_COPY[props.field];
  const short = useWindowDimensions().height < SHORT_SCREEN;
  return (
    <View style={[styles.question, short && styles.questionShort]}>
      <View style={styles.heading}>
        <Txt variant="title" accessibilityRole="header">
          {title}
        </Txt>
        <Txt color="muted">{hint}</Txt>
      </View>
      <Control {...props} />
    </View>
  );
}

const styles = StyleSheet.create({
  question: { flexGrow: 1, justifyContent: 'space-between', gap: space.xl },
  questionShort: { gap: space.m },
  heading: { gap: space.m },
  stack: { gap: space.m },
  choices: { gap: space.s + space.xs },
  dial: { gap: space.m },
  dialNumber: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 6 },
  dialSuffix: { paddingBottom: 18 },
  input: {
    ...type.title,
    lineHeight: undefined,
    color: colors.text,
    backgroundColor: colors.surface,
    borderRadius: radius.l,
    minHeight: 96,
    paddingHorizontal: space.l,
    paddingVertical: space.m,
  },
});
