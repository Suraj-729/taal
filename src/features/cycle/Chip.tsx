import { StyleSheet } from 'react-native';

import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { colors, radius, space, TOUCH } from '@/theme';

interface Props {
  label: string;
  selected: boolean;
  /** One of a few, or any number of them. */
  role: 'radio' | 'checkbox';
  onPress: () => void;
}

export function Chip({ label, selected, role, onPress }: Props) {
  return (
    <Press
      accessibilityRole={role}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.chip, selected && styles.on]}>
      <Txt variant="strong" color={selected ? 'ink' : 'text'}>
        {label}
      </Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: TOUCH,
    minWidth: TOUCH,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: space.m,
    borderRadius: radius.pill,
    backgroundColor: colors.raised,
  },
  on: { backgroundColor: colors.text },
});
