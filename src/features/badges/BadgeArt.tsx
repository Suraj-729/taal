import { Canvas, Circle, Group, Path, Rect } from '@shopify/react-native-skia';
import { StyleSheet, View } from 'react-native';

import { Txt } from '@/components/Txt';
import { badgeShape, type BadgeId } from '@/logic/badges';
import { colors } from '@/theme';

import { BADGE_LOOK } from './words';

/** The four goals that fill the blob, bottom up. */
const BANDS = [colors.move, colors.water, colors.protein, colors.fibre];

interface Props {
  id: BadgeId;
  size: number;
  /** Not earned yet: only its outline. */
  open?: boolean;
}

/** Each badge has its own shape. The words beside it say the same for screen readers. */
export function BadgeArt({ id, size, open = false }: Props) {
  const { tone, bumps, depth, mark } = BADGE_LOOK[id];
  const edge = open ? 2 : 0;
  const path = badgeShape(bumps, depth, size - 2 * edge);
  const band = size / BANDS.length;
  const blob = mark === '';
  return (
    <View
      style={[styles.frame, { width: size, height: size }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        <Group transform={[{ translateX: edge }, { translateY: edge }]}>
          {open ? (
            <Path path={path} style="stroke" strokeWidth={3} strokeJoin="round" color={colors.line} />
          ) : blob ? (
            <Group clip={path}>
              {BANDS.map((color, i) => (
                <Rect key={color} x={0} y={size - band * (i + 1)} width={size} height={band + 1} color={color} />
              ))}
            </Group>
          ) : (
            <Path path={path} color={colors[tone]} />
          )}
          {blob &&
            [0.4, 0.6].map((x) => (
              <Circle key={x} cx={size * x} cy={size * 0.46} r={size * 0.055} color={open ? colors.line : colors.ink} />
            ))}
        </Group>
      </Canvas>
      {!blob && (
        <Txt
          variant="title"
          color={open ? 'muted' : 'ink'}
          allowFontScaling={false}
          style={{ fontSize: size * markSize(mark), lineHeight: size * 0.5, letterSpacing: -0.5 }}>
          {mark}
        </Txt>
      )}
    </View>
  );
}

const markSize = (mark: string) => (mark.length > 4 ? 0.21 : mark.length === 3 ? 0.31 : mark.length === 2 ? 0.38 : 0.48);

const styles = StyleSheet.create({ frame: { alignItems: 'center', justifyContent: 'center' } });
