import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { badgeOf, BADGES, nextBadges } from '@/logic/badges';
import { useBadges } from '@/store/badges';
import { colors, radius, space } from '@/theme';

import { BadgeArt } from './BadgeArt';

const SHOWN = 3;

/** The latest badges on Progress, or the nearest one before there are any. Opens all of them. */
export function BadgeStrip() {
  const { status, earned, standings } = useBadges();
  if (status === 'loading' && standings.length === 0) return null;
  if (status === 'error' && standings.length === 0) {
    return <Txt color="muted">Badges didn’t load. They’ll be back the next time you open Taal.</Txt>;
  }

  const latest = earned.slice(0, SHOWN);
  const next = nextBadges(standings, new Set(), 1)[0];
  const spoken =
    latest.length > 0
      ? `${earned.length} of ${BADGES.length} badges. Latest: ${latest.map(({ id }) => badgeOf(id).name).join(', ')}`
      : 'No badges yet';
  return (
    <Press
      accessibilityLabel={spoken}
      accessibilityHint="Shows every badge"
      onPress={() => router.push('/badges')}
      style={styles.card}>
      <View style={styles.row}>
        {latest.length > 0
          ? latest.map(({ id }) => (
              <View key={id} style={styles.badge}>
                <BadgeArt id={id} size={76} />
                <Txt variant="small" numberOfLines={2} style={styles.name}>
                  {badgeOf(id).name}
                </Txt>
              </View>
            ))
          : next && (
              <>
                <BadgeArt id={next.id} size={76} open />
                <View style={styles.first}>
                  <Txt variant="strong">Your first badge</Txt>
                  <Txt color="muted">{badgeOf(next.id).how}</Txt>
                </View>
              </>
            )}
      </View>
      <Txt variant="strong" style={styles.all}>
        {latest.length > 0 ? `See all ${earned.length}` : 'See what’s next'}
      </Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.l, backgroundColor: colors.surface, padding: space.m, gap: space.m },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  badge: { flex: 1, maxWidth: 110, alignItems: 'center', gap: space.s },
  name: { textAlign: 'center' },
  first: { flex: 1, alignSelf: 'center' },
  all: { textAlign: 'center' },
});
