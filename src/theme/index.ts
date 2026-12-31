import { Platform, type TextStyle } from 'react-native';
import { Easing, type WithSpringConfig, type WithTimingConfig } from 'react-native-reanimated';

export const colors = {
  base: '#0E0F12',
  surface: '#1A1C21',
  raised: '#272A31',
  line: '#4A4E58',
  text: '#F4F1EA',
  muted: '#A9A79F',
  /** Text on any coloured or off-white block. */
  ink: '#0E0F12',
  // One colour per metric, used for nothing else.
  move: '#C8FF2E',
  food: '#FF5C4D',
  protein: '#5B8CFF',
  fibre: '#4FE0B0',
  water: '#A8E4FF',
} as const;

export type ColorName = keyof typeof colors;

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 32, xxl: 48 } as const;
export const radius = { m: 20, l: 28, xl: 36, pill: 999 } as const;
/** Smallest touch target allowed. */
export const TOUCH = 48;
export const GUTTER = 20;

export const fonts = {
  heavy: 'BricolageGrotesque_800ExtraBold',
  bold: 'BricolageGrotesque_700Bold',
  body: 'Inter_400Regular',
  strong: 'Inter_600SemiBold',
} as const;

const trim: TextStyle = Platform.OS === 'android' ? { includeFontPadding: false } : {};

export const type = {
  hero: { ...trim, fontFamily: fonts.heavy, fontSize: 104, lineHeight: 104, letterSpacing: -4 },
  title: { ...trim, fontFamily: fonts.heavy, fontSize: 42, lineHeight: 44, letterSpacing: -1.2 },
  heading: { ...trim, fontFamily: fonts.bold, fontSize: 24, lineHeight: 29, letterSpacing: -0.4 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  strong: { fontFamily: fonts.strong, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
} satisfies Record<string, TextStyle>;

export type TypeName = keyof typeof type;

/** For anything a finger touches. Mass is set because Reanimated's own default is 4. */
export const spring = { mass: 1, damping: 17, stiffness: 180 } satisfies WithSpringConfig;
export const fade = {
  duration: 200,
  easing: Easing.out(Easing.quad),
} satisfies WithTimingConfig;
