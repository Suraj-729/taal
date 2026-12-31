import { Canvas, Fill, Path } from '@shopify/react-native-skia';
import { StyleSheet } from 'react-native';

import { colors } from '@/theme';

const SQUARE = 14;

/** The usual pattern for "nothing here": what a see-through picture is shown on. */
export function Checker({ width, height }: { width: number; height: number }) {
  let path = '';
  for (let y = 0; y * SQUARE < height; y++) {
    for (let x = y % 2; x * SQUARE < width; x += 2) {
      path += `M${x * SQUARE} ${y * SQUARE}h${SQUARE}v${SQUARE}h${-SQUARE}Z`;
    }
  }
  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Fill color={colors.raised} />
      <Path path={path} color={colors.line} />
    </Canvas>
  );
}
