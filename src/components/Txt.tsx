import { Text, type TextProps } from 'react-native';

import { colors, type, type ColorName, type TypeName } from '@/theme';

interface Props extends TextProps {
  variant?: TypeName;
  color?: ColorName;
}

/** Big type grows less than body text, so large-font settings stay readable without overflowing. */
const MAX_SCALE: Record<TypeName, number> = {
  hero: 1,
  title: 1.25,
  heading: 1.4,
  body: 2,
  strong: 2,
  small: 2,
};

export function Txt({ variant = 'body', color = 'text', style, ...rest }: Props) {
  return (
    <Text
      maxFontSizeMultiplier={MAX_SCALE[variant]}
      {...rest}
      style={[type[variant], { color: colors[color] }, style]}
    />
  );
}
