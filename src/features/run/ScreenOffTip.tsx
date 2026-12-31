import { isBatteryOptimizationEnabledAsync } from 'expo-battery';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Txt } from '@/components/Txt';
import type { Run } from '@/db/types';
import { colors, radius, space } from '@/theme';

/** A break this long usually means the phone put the app to sleep. */
export const LONG_GAP_MS = 60_000;

/**
 * Some phones stop apps once the screen is off, whatever Android says. Shown before the first
 * run and after a run with a long break in it, and only while the phone is still allowed to.
 */
export function ScreenOffTip({ lastRun }: { lastRun: Run | null }) {
  const [limited, setLimited] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android') return;
      isBatteryOptimizationEnabledAsync().then(setLimited, () => setLimited(false));
    }, []),
  );
  const broken = lastRun !== null && lastRun.longestGapMs >= LONG_GAP_MS;
  if (!limited || (lastRun !== null && !broken)) return null;

  const open = () =>
    Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() =>
      Linking.openSettings(),
    );
  return (
    <View style={styles.tip}>
      <Txt variant="strong">
        {broken ? 'Your last run had a break in it' : 'Running with the screen locked?'}
      </Txt>
      <Txt color="muted">
        Some phones stop apps to save battery. Find Taal in this list and set it to “Don’t optimise”
        or “Unrestricted”.
      </Txt>
      <Button kind="quiet" label="Open battery settings" onPress={() => void open()} />
    </View>
  );
}

const styles = StyleSheet.create({
  tip: {
    borderRadius: radius.l,
    borderWidth: 2,
    borderColor: colors.raised,
    padding: space.m + space.xs,
    gap: space.xs,
  },
});
