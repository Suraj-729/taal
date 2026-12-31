import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { colors, fonts, spring, type ColorName } from '@/theme';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
/** Glyph widths of Bricolage Grotesque ExtraBold, as a share of font size. */
const DIGIT_WIDTHS = [0.67, 0.36, 0.613, 0.611, 0.638, 0.615, 0.662, 0.517, 0.661, 0.658];
const WIDEST_DIGIT = Math.max(...DIGIT_WIDTHS);
const MARK_WIDTHS: Record<string, number> = {
  ',': 0.212,
  '.': 0.252,
  ':': 0.262,
  '–': 0.545,
  "'": 0.187,
  '"': 0.381,
};
const TIGHTEN = 0.015;
const LINE = 1.08;

const isDigit = (char: string) => char >= '0' && char <= '9';
const charWidth = (char: string) =>
  ((isDigit(char) ? DIGIT_WIDTHS[Number(char)] : MARK_WIDTHS[char]) ?? WIDEST_DIGIT) - TIGHTEN;

interface Props {
  /** Already formatted, for example "2,099" or 6'0". */
  value: string;
  size: number;
  /** The number shrinks to fit inside this many points. */
  maxWidth?: number;
  color?: ColorName;
  /** Spoken by screen readers in place of the separate digits. */
  label: string;
  /** Roll up from zero the first time it appears. */
  rollIn?: boolean;
}

interface CellProps {
  size: number;
  color: ColorName;
}

function charStyle({ size, color }: CellProps) {
  return {
    fontFamily: fonts.heavy,
    fontSize: size,
    lineHeight: size * LINE,
    height: size * LINE,
    color: colors[color],
    includeFontPadding: false,
  };
}

function Digit({ digit, rollIn, ...cell }: CellProps & { digit: number; rollIn: boolean }) {
  const { size } = cell;
  const width = charWidth(String(digit));
  const position = useSharedValue(rollIn ? 0 : digit);
  const room = useSharedValue(width);

  useEffect(() => {
    position.set(withSpring(digit, spring));
    room.set(withSpring(width, spring));
  }, [digit, width, position, room]);

  // The window narrows around thin digits like 1, so no number shows gaps.
  const windowStyle = useAnimatedStyle(() => ({ width: room.get() * size }));
  const columnStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -position.get() * size * LINE }],
  }));

  return (
    <Animated.View style={[styles.window, { height: size * LINE }, windowStyle]}>
      <Animated.View style={[{ width: WIDEST_DIGIT * size }, columnStyle]}>
        {DIGITS.map((char) => (
          <Text key={char} allowFontScaling={false} style={charStyle(cell)}>
            {char}
          </Text>
        ))}
      </Animated.View>
    </Animated.View>
  );
}

/** Each digit rolls to its new value. Digits are keyed from the right so units stay units. */
export function RollingNumber(props: Props) {
  const { value, size, maxWidth = Infinity, color = 'text', label, rollIn = false } = props;
  const chars = [...value];
  const widthPerPoint = chars.reduce((sum, char) => sum + charWidth(char), 0);
  const fitted = Math.floor(Math.min(size, maxWidth / widthPerPoint));

  return (
    <View accessible accessibilityRole="text" accessibilityLabel={label} style={styles.row}>
      {chars.map((char, index) => {
        const key = chars.length - index;
        return (
          <Animated.View key={key} entering={FadeIn.duration(150)}>
            {isDigit(char) ? (
              <Digit digit={Number(char)} rollIn={rollIn} size={fitted} color={color} />
            ) : (
              <Text
                allowFontScaling={false}
                style={[charStyle({ size: fitted, color }), { width: charWidth(char) * fitted }]}>
                {char}
              </Text>
            )}
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  window: { overflow: 'hidden' },
});
