import { StyleSheet } from 'react-native';

import { colors, radius, space } from '@/theme';

import { Press } from './Press';
import { Txt } from './Txt';

interface Props {
  label: string;
  /** Longer wording for screen readers. */
  hint?: string;
  quiet?: boolean;
  disabled?: boolean;
  onPress: () => void;
}

/** The button used on coloured slabs, where off-white would not stand out. */
export function InkButton({ label, hint, quiet = false, disabled = false, onPress }: Props) {
  return (
    <Press
      accessibilityLabel={hint ?? label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, !quiet && styles.solid]}>
      <Txt variant={quiet ? 'strong' : 'heading'} color={quiet ? 'ink' : 'text'}>
        {label}
      </Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 60,
    paddingHorizontal: space.l,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solid: { backgroundColor: colors.ink },
});
