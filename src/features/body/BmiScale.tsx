import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Txt } from '@/components/Txt';
import { bmiBands } from '@/logic/bmi';
import type { BmiStandard } from '@/logic/types';
import { colors, radius, spring } from '@/theme';

/** The part of the BMI range the bar shows. Values outside sit at the ends. */
const LOW = 15;
const HIGH = 40;
const share = (bmi: number) => (Math.min(HIGH, Math.max(LOW, bmi)) - LOW) / (HIGH - LOW);

interface Props {
  bmi: number;
  /** Your own BMI, kept in view as a faint marker while trying other weights. */
  own?: number;
  standard: BmiStandard;
  activeBand: string;
}

/** Neutral greys on purpose: this shows where a number falls, not whether it is good. */
export function BmiScale({ bmi, own, standard, activeBand }: Props) {
  // It starts at the low end, so the marker swings up to your number when the tab first opens.
  const position = useSharedValue(0);
  useEffect(() => {
    position.set(withSpring(share(bmi), spring));
  }, [bmi, position]);
  const marker = useAnimatedStyle(() => ({ left: `${position.get() * 100}%` }));
  const bands = bmiBands(standard);

  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={styles.markerTrack}>
        {own !== undefined && (
          <View style={[styles.marker, styles.own, { left: `${share(own) * 100}%` }]} />
        )}
        <Animated.View style={[styles.marker, marker]} />
      </View>
      <View style={styles.bar}>
        {bands.map((band) => (
          <View
            key={band.id}
            style={[
              styles.band,
              {
                flexGrow: share(band.to) - share(band.from),
                backgroundColor: band.id === activeBand ? colors.muted : colors.raised,
              },
            ]}
          />
        ))}
      </View>
      <View style={styles.edges}>
        {bands.slice(1).map((band) => (
          <View key={band.id} style={[styles.edge, { left: `${share(band.from) * 100}%` }]}>
            <Txt variant="small" color="muted" maxFontSizeMultiplier={1.2}>
              {band.from}
            </Txt>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  markerTrack: { height: 22 },
  marker: {
    position: 'absolute',
    width: 12,
    height: 18,
    marginLeft: -6,
    borderRadius: 6,
    backgroundColor: colors.text,
  },
  own: { backgroundColor: colors.line },
  bar: { flexDirection: 'row', height: 28, gap: 4 },
  band: { flexBasis: 0, borderRadius: radius.m / 2 },
  edges: { height: 26 },
  edge: { position: 'absolute', width: 48, marginLeft: -24, alignItems: 'center', paddingTop: 4 },
});
