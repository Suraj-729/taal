import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { colors, GUTTER, radius, space, spring } from '@/theme';

import { Press } from './Press';
import { RollingNumber } from './RollingNumber';
import { Txt } from './Txt';

const OVERLAP = 36;

interface FrameProps {
  tone: 'move' | 'water' | 'food' | 'protein' | 'fibre';
  first?: boolean;
  last?: boolean;
  children: ReactNode;
}

/** The coloured block itself. Later blocks tuck over the bottom of the one before. */
export function SlabFrame({ tone, first, last, children }: FrameProps) {
  return (
    <View
      style={[
        styles.slab,
        { backgroundColor: colors[tone] },
        !first && styles.tucked,
        !last && styles.under,
      ]}>
      {children}
    </View>
  );
}

interface Props {
  tone: 'food' | 'protein' | 'fibre';
  value: string;
  unit: string;
  name: string;
  first?: boolean;
  last?: boolean;
  open?: boolean;
  onPress?: () => void;
  children?: ReactNode;
}

export const slabLayout = LinearTransition.springify()
  .mass(spring.mass)
  .damping(spring.damping)
  .stiffness(spring.stiffness);

export function Slab(props: Props) {
  const { tone, value, unit, name, first, last, open = false, onPress, children } = props;
  const big = tone === 'food';
  const { width, fontScale } = useWindowDimensions();
  const unitRoom = 60 * Math.min(fontScale, 1.4);
  const numberRoom = width - 2 * (GUTTER + space.l) - space.s - unitRoom;
  const content = (
    <SlabFrame tone={tone} first={first} last={last}>
      <Txt variant="strong" color="ink">
        {name}
      </Txt>
      <View style={styles.numberRow}>
        <RollingNumber
          value={value}
          size={big ? 96 : 64}
          maxWidth={numberRoom}
          color="ink"
          label={`${value} ${unit}, ${name}`}
          rollIn
        />
        <View style={big ? styles.unitBig : styles.unit}>
          <Txt variant="heading" color="ink" importantForAccessibility="no">
            {unit}
          </Txt>
        </View>
      </View>
      {open && <Animated.View entering={FadeIn.duration(200)}>{children}</Animated.View>}
    </SlabFrame>
  );

  return (
    <Animated.View layout={slabLayout}>
      {onPress ? (
        <Press
          accessibilityLabel={`${name}, ${value} ${unit}`}
          accessibilityHint="Shows how this number was worked out"
          accessibilityState={{ expanded: open }}
          onPress={onPress}>
          {content}
        </Press>
      ) : (
        content
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  slab: { borderRadius: radius.xl, padding: space.l, gap: space.xs },
  tucked: { marginTop: -OVERLAP },
  under: { paddingBottom: space.l + OVERLAP },
  numberRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s },
  unit: { paddingBottom: 8 },
  unitBig: { paddingBottom: 14 },
});
