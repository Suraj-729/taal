import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { BadgeArt } from '@/features/badges/BadgeArt';
import { BADGE_LOOK, badgeProgress } from '@/features/badges/words';
import { badgeOf, nextBadges, type BadgeStanding } from '@/logic/badges';
import { formatDay, localDay } from '@/logic/dates';
import { useBadges } from '@/store/badges';
import { useNow } from '@/store/useNow';
import { colors, radius, space } from '@/theme';

const NEXT = 3;

function NextBadge({ standing }: { standing: BadgeStanding }) {
  const { name, how } = badgeOf(standing.id);
  const progress = badgeProgress(standing);
  return (
    <View
      accessible
      accessibilityLabel={`${name}. ${how}.${progress ? ` ${progress.text}.` : ''}`}
      style={styles.row}>
      <BadgeArt id={standing.id} size={72} open />
      <View style={styles.words}>
        <Txt variant="strong">{name}</Txt>
        <Txt color="muted">{how}</Txt>
        {progress && (
          <>
            <View style={styles.track}>
              <View
                style={[
                  styles.done,
                  { width: `${progress.share * 100}%`, backgroundColor: colors[BADGE_LOOK[standing.id].tone] },
                ]}
              />
            </View>
            <Txt variant="small">{progress.text}</Txt>
          </>
        )}
      </View>
    </View>
  );
}

export default function Badges() {
  const insets = useSafeAreaInsets();
  const today = localDay(useNow());
  const { status, earned, standings, check, markSeen } = useBadges();
  useEffect(() => {
    markSeen().catch((error: unknown) => console.warn('Could not save that badges were seen', error));
  }, [markSeen]);

  const next = nextBadges(standings, new Set(earned.map(({ id }) => id)), NEXT);
  return (
    <Screen
      title="Badges"
      corner={{ label: 'Done', onPress: () => (router.canGoBack() ? router.back() : router.replace('/progress')) }}>
      {status === 'loading' && <ActivityIndicator color={colors.text} accessibilityLabel="Loading badges" />}
      {status === 'error' && (
        <View style={styles.notice}>
          <Txt variant="strong">Your badges didn’t load</Txt>
          <Txt>They are still saved on this phone.</Txt>
          <Button kind="quiet" label="Try again" onPress={() => void check()} />
        </View>
      )}
      {status === 'ready' && earned.length === 0 && (
        <Txt color="muted">None yet. They come by themselves as you use Taal.</Txt>
      )}
      <View style={styles.list}>
        {earned.map(({ id, day }) => {
          const { name, how } = badgeOf(id);
          const when = formatDay(day, today);
          return (
            <View key={id} accessible accessibilityLabel={`${name}. ${how}. ${when}`} style={styles.row}>
              <BadgeArt id={id} size={72} />
              <View style={styles.words}>
                <Txt variant="heading">{name}</Txt>
                <Txt>{how}</Txt>
                <Txt variant="small" color="muted">
                  {when}
                </Txt>
              </View>
            </View>
          );
        })}
      </View>
      {next.length > 0 && (
        <View style={styles.next}>
          <Txt variant="heading" accessibilityRole="header">
            Next up
          </Txt>
          <View style={styles.list}>
            {next.map((standing) => (
              <NextBadge key={standing.id} standing={standing} />
            ))}
          </View>
        </View>
      )}
      <Txt variant="small" color="muted" style={{ paddingBottom: insets.bottom }}>
        A badge you have stays yours, even if you delete the run behind it.
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: { borderRadius: radius.l, backgroundColor: colors.raised, padding: space.l, gap: space.xs },
  list: { gap: space.s },
  next: { gap: space.m, paddingTop: space.s },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    padding: space.m,
    borderRadius: radius.l,
    backgroundColor: colors.surface,
  },
  words: { flex: 1, gap: 2 },
  track: { height: 10, borderRadius: radius.pill, backgroundColor: colors.raised, overflow: 'hidden', marginTop: space.s },
  done: { height: '100%', borderRadius: radius.pill },
});
