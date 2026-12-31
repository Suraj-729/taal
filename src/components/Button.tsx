import { ActivityIndicator, StyleSheet } from 'react-native';

import { colors, radius, space } from '@/theme';

import { Press } from './Press';
import { Txt } from './Txt';

interface Props {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'quiet';
  disabled?: boolean;
  busy?: boolean;
}

export function Button({ label, onPress, kind = 'primary', disabled = false, busy = false }: Props) {
  const primary = kind === 'primary';
  const off = disabled || busy;
  return (
    <Press
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={[styles.base, primary ? styles.primary : styles.quiet, disabled && styles.disabled]}>
      {busy ? (
        <ActivityIndicator color={primary ? colors.ink : colors.text} />
      ) : (
        <Txt
          variant={primary ? 'heading' : 'strong'}
          color={disabled ? 'muted' : primary ? 'ink' : 'text'}>
          {label}
        </Txt>
      )}
    </Press>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.l,
    paddingVertical: space.s,
  },
  primary: { minHeight: 68, backgroundColor: colors.text },
  quiet: { minHeight: 52 },
  disabled: { backgroundColor: colors.surface },
});
