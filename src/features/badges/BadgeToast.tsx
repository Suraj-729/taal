import * as Haptics from 'expo-haptics';
import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOutUp, SlideInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import type { EarnedBadge } from '@/db/badgeQueries';
import { badgeOf } from '@/logic/badges';
import { useBadges } from '@/store/badges';
import { useRun } from '@/store/run';
import { colors, GUTTER, radius, space, spring } from '@/theme';

import { BadgeArt } from './BadgeArt';

/** Lets the screen underneath have its own moment first, like the end of a run. */
const WAIT_MS = 1400;
const SHOW_MS = 5000;

/** Drops in from the top of any screen when a badge is earned. Never in the middle of a run. */
export function BadgeToast() {
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const earned = useBadges((state) => state.earned);
  const markSeen = useBadges((state) => state.markSeen);
  const busy = useRun((state) => state.phase !== 'idle');
  const [shown, setShown] = useState<readonly EarnedBadge[]>([]);

  const fresh = earned.filter(({ seen }) => !seen);
  const waiting = fresh.length > 0 && !busy && path !== '/badges';
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      setShown(useBadges.getState().earned.filter(({ seen }) => !seen));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      markSeen().catch((error: unknown) => console.warn('Could not save that a badge was seen', error));
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting, markSeen]);
  useEffect(() => {
    if (shown.length === 0) return;
    const timer = setTimeout(() => setShown([]), SHOW_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  const first = shown[0];
  if (!first) return null;
  const one = shown.length === 1;
  const title = one ? `New badge: ${badgeOf(first.id).name}` : `${shown.length} new badges`;
  const detail = one ? badgeOf(first.id).how : shown.map(({ id }) => badgeOf(id).name).join(', ');
  return (
    <View pointerEvents="box-none" style={[styles.place, { top: insets.top + space.s }]}>
      <Animated.View
        entering={SlideInUp.springify().mass(spring.mass).damping(spring.damping).stiffness(spring.stiffness)}
        exiting={FadeOutUp.duration(200)}>
        <Press
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${title}. ${detail}`}
          accessibilityHint="Shows your badges"
          onPress={() => {
            setShown([]);
            router.push('/badges');
          }}
          style={styles.toast}>
          <View style={styles.art}>
            <BadgeArt id={first.id} size={52} />
          </View>
          <View style={styles.words}>
            <Txt variant="strong" color="ink">
              {title}
            </Txt>
            <Txt variant="small" color="ink" numberOfLines={2}>
              {detail}
            </Txt>
          </View>
        </Press>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: GUTTER, right: GUTTER },
  // Off-white like a button, because it is one.
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingVertical: space.s + space.xs,
    paddingHorizontal: space.m,
    borderRadius: radius.l,
    backgroundColor: colors.text,
  },
  // Streak badges are off-white too, so every badge sits on ink here.
  art: { padding: space.s, borderRadius: radius.m, backgroundColor: colors.ink },
  words: { flex: 1 },
});
