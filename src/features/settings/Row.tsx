import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { colors, radius, space, TOUCH } from '@/theme';

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Txt variant="heading" accessibilityRole="header">
        {title}
      </Txt>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

interface LinkRowProps {
  label: string;
  value: string;
  onPress: () => void;
}

/** A setting that opens somewhere else to be changed. */
export function LinkRow({ label, value, onPress }: LinkRowProps) {
  return (
    <Press accessibilityLabel={`${label}, ${value}`} onPress={onPress} style={styles.row}>
      <Txt style={styles.label}>{label}</Txt>
      <Txt variant="strong" style={styles.value}>
        {value}
      </Txt>
    </Press>
  );
}

interface StepperProps {
  /** Read out with the buttons. */
  label: string;
  value: number;
  /** The result, for example "78 g". */
  text: string;
  /** The rule behind it, for example "1.2 g per kg". */
  rule?: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

/** A number between two buttons. */
export function Stepper({ label, value, text, rule, min, max, step, onChange }: StepperProps) {
  // Move to the next whole step, so 0.83 goes to 0.9 or 0.8 and never drifts.
  const up = Math.min(max, (Math.floor(value / step + 1e-9) + 1) * step);
  const down = Math.max(min, (Math.ceil(value / step - 1e-9) - 1) * step);
  const tidy = (n: number) => Number(n.toFixed(2));

  const nudge = (sign: '−' | '+', to: number, disabled: boolean) => (
    <Press
      accessibilityLabel={`${sign === '+' ? 'Raise' : 'Lower'} ${label}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => onChange(tidy(to))}
      style={styles.nudge}>
      <Txt variant="heading" color={disabled ? 'line' : 'text'}>
        {sign}
      </Txt>
    </Press>
  );

  return (
    <View style={styles.controls}>
      {nudge('−', down, value <= min + 1e-9)}
      <View accessibilityLiveRegion="polite" style={styles.stepperValue}>
        <Txt variant="heading">{text}</Txt>
        {rule && (
          <Txt variant="small" color="muted" style={styles.center}>
            {rule}
          </Txt>
        )}
      </View>
      {nudge('+', up, value >= max - 1e-9)}
    </View>
  );
}

interface StepperRowProps extends StepperProps {
  /** Shown only when the value differs from the default. */
  onReset?: () => void;
}

export function StepperRow({ onReset, ...stepper }: StepperRowProps) {
  const { label } = stepper;
  return (
    <View style={styles.stepper}>
      <Txt>{label}</Txt>
      <Stepper {...stepper} />
      {onReset && (
        <Press accessibilityLabel={`Use the default for ${label}`} onPress={onReset} style={styles.reset}>
          <Txt variant="small" color="muted">
            Use the default
          </Txt>
        </Press>
      )}
    </View>
  );
}

export function ControlRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.stepper}>
      <Txt>{label}</Txt>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.s + space.xs },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.l,
    paddingHorizontal: space.m + space.xs,
    paddingVertical: space.s,
  },
  row: {
    minHeight: TOUCH + space.s,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingVertical: space.s,
  },
  label: { flexShrink: 0 },
  value: { flex: 1, textAlign: 'right' },
  stepper: { paddingVertical: space.s + space.xs, gap: space.s },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  stepperValue: { flex: 1, alignItems: 'center' },
  center: { textAlign: 'center' },
  nudge: {
    width: 64,
    height: TOUCH,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reset: { minHeight: TOUCH, alignItems: 'center', justifyContent: 'center' },
});
