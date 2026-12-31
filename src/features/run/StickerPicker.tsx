import { ScrollView, StyleSheet, Text } from 'react-native';

import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { colors, GUTTER, radius, space } from '@/theme';

import { STICKERS } from './stickers';

const SIZE = 60;

interface Props {
  value: string;
  onChange: (key: string) => void;
}

/** One row to slide through. */
export function StickerPicker({ value, onChange }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="radiogroup"
      accessibilityLabel="Emoji"
      style={styles.row}
      contentContainerStyle={styles.content}>
      {STICKERS.map(({ key, name, emoji }) => {
        const selected = key === value;
        return (
          <Press
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={name}
            onPress={() => onChange(key)}
            style={[styles.cell, emoji === null && styles.none, selected && styles.selected]}>
            {emoji === null ? (
              <Txt variant="strong" color={selected ? 'ink' : 'text'} maxFontSizeMultiplier={1.2}>
                None
              </Txt>
            ) : (
              <Text allowFontScaling={false} style={styles.emoji}>
                {emoji}
              </Text>
            )}
          </Press>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { marginHorizontal: -GUTTER, flexGrow: 0 },
  content: { paddingHorizontal: GUTTER, gap: space.s },
  cell: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.m,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  none: { width: SIZE + space.m },
  selected: { backgroundColor: colors.text },
  // Black text colour, because some emoji fonts tint their glyphs with it.
  emoji: { fontSize: 30, lineHeight: 38, color: colors.ink },
});
