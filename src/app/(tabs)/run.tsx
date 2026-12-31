import { useLowPowerMode } from 'expo-battery';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { Press } from '@/components/Press';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import type { Run } from '@/db/types';
import { RouteSketch } from '@/features/run/RouteSketch';
import { ScreenOffTip } from '@/features/run/ScreenOffTip';
import { useGpsStatus } from '@/features/run/useGpsStatus';
import { formatClock, formatDay, localDay } from '@/logic/dates';
import { averagePace, formatDuration, formatKm, formatPace } from '@/logic/run';
import { askForGps, turnLocationOn, type GpsStatus } from '@/services/gps';
import { getPermission, requestPermission } from '@/services/permissions';
import { useRun } from '@/store/run';
import { useNow } from '@/store/useNow';
import { useRuns } from '@/store/useRuns';
import { colors, radius, space, TOUCH } from '@/theme';

const SKETCH = 72;

/** What stands between here and a run, and the one button that clears it. */
const BLOCKERS: Record<
  Exclude<GpsStatus, 'ready'>,
  { title: string; body: string; action: string; fix: () => Promise<unknown> }
> = {
  askable: {
    title: 'Runs need your location',
    body: 'It measures distance and draws your route, only after you tap Start. Routes stay on this phone.',
    action: 'Allow location',
    fix: askForGps,
  },
  blocked: {
    title: 'Location is blocked for Taal',
    body: 'Open settings, tap Permissions, then Location, and allow it while using the app.',
    action: 'Open settings',
    fix: Linking.openSettings,
  },
  approximate: {
    title: 'Taal only gets a rough location',
    body: 'That is off by kilometres, so it can’t measure a run. Turn on precise location.',
    action: 'Use precise location',
    fix: async () => {
      if ((await askForGps()) === 'approximate') await Linking.openSettings();
    },
  },
  off: {
    title: 'Your phone’s location is off',
    body: 'Turn it on to measure a run. You can switch it off again afterwards.',
    action: 'Turn on location',
    fix: turnLocationOn,
  },
};

function RunRow({ run, today }: { run: Run; today: string }) {
  const km = formatKm(run.distanceM);
  const when = `${formatDay(run.day, today)}, ${formatClock(run.startedAt)}`;
  const pace = formatPace(averagePace(run.distanceM, run.movingMs));
  const time = formatDuration(run.movingMs);
  return (
    <Press
      accessibilityLabel={`${km} kilometres, ${when}, ${time}, ${pace} per kilometre`}
      onPress={() => router.push({ pathname: '/run/[id]', params: { id: run.id } })}
      style={styles.row}>
      <View style={styles.sketch}>
        <RouteSketch path={run.sketch} size={SKETCH} />
      </View>
      <View style={styles.facts}>
        <Txt variant="title" maxFontSizeMultiplier={1.1}>{`${km} km`}</Txt>
        <Txt color="muted">{when}</Txt>
        <Txt variant="small" color="muted">{`${time} at ${pace} /km`}</Txt>
      </View>
    </Press>
  );
}

export default function RunTab() {
  const today = localDay(useNow());
  const phase = useRun((state) => state.phase);
  const prepare = useRun((state) => state.prepare);
  const [gps, checkGps] = useGpsStatus();
  const { status, runs, hasMore, reload, showMore } = useRuns();
  const batterySaver = useLowPowerMode();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setProblem(null);
    setBusy(true);
    try {
      // The notification keeps the run going with the screen locked, so ask before the first one.
      if ((await getPermission('notifications')) === 'askable') await requestPermission('notifications');
      const starting = prepare();
      router.push('/run/live');
      await starting;
    } catch (error) {
      console.error('Could not start GPS', error);
      setProblem('GPS didn’t start. Close other map apps, then try again.');
    } finally {
      setBusy(false);
    }
  };

  const clear = async (fix: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fix();
    } catch (error) {
      console.warn('Could not fix the location setting', error);
      setProblem('That didn’t work. You can change it in your phone’s settings.');
    } finally {
      setBusy(false);
      checkGps();
    }
  };

  const blocker =
    gps === 'checking' || gps === 'error' || gps === 'ready' || phase !== 'idle' ? null : BLOCKERS[gps];

  const footer = blocker ? (
    <View style={styles.footer}>
      <View accessibilityLiveRegion="polite" style={styles.notice}>
        <Txt variant="heading">{blocker.title}</Txt>
        <Txt>{blocker.body}</Txt>
      </View>
      <Button label={blocker.action} busy={busy} onPress={() => void clear(blocker.fix)} />
    </View>
  ) : phase !== 'idle' ? (
    <Button label="Back to your run" onPress={() => router.push('/run/live')} />
  ) : (
    <View style={styles.footer}>
      {batterySaver && (
        <View style={styles.notice}>
          <Txt variant="strong">Battery saver is on</Txt>
          <Txt>It can stop GPS when the screen locks. Turn it off for this run if you can.</Txt>
        </View>
      )}
      <Button label="Start" busy={busy || gps === 'checking'} onPress={() => void start()} />
    </View>
  );

  return (
    <Screen title="Run" footer={footer}>
      {problem && <Txt accessibilityLiveRegion="assertive">{problem}</Txt>}

      {status === 'loading' && <ActivityIndicator color={colors.text} style={styles.loading} />}
      {status === 'error' && (
        <View style={styles.empty}>
          <Txt variant="heading">Your runs didn’t load</Txt>
          <Txt color="muted">They are still saved on this phone.</Txt>
          <Button kind="quiet" label="Try again" onPress={() => void reload()} />
        </View>
      )}
      {status === 'ready' && runs.length === 0 && (
        <View style={styles.empty}>
          <Txt variant="hero" color="move" maxFontSizeMultiplier={1} style={styles.poster}>
            Go draw a line.
          </Txt>
          <Txt>
            Every run leaves a shape on the map. Walks count too, and your first one shows up here.
          </Txt>
        </View>
      )}
      {runs.length > 0 && (
        <View style={styles.list}>
          {runs.map((run) => (
            <RunRow key={run.id} run={run} today={today} />
          ))}
          {hasMore && <Button kind="quiet" label="Show older" onPress={showMore} />}
        </View>
      )}
      {status === 'ready' && gps === 'ready' && <ScreenOffTip lastRun={runs[0] ?? null} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space.s + space.xs },
  notice: {
    borderRadius: radius.l,
    backgroundColor: colors.raised,
    padding: space.l,
    gap: space.xs,
  },
  loading: { minHeight: 120 },
  empty: { gap: space.m },
  poster: { fontSize: 76, lineHeight: 74, letterSpacing: -2.5 },
  list: { gap: space.s },
  row: {
    minHeight: TOUCH * 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    padding: space.m,
    borderRadius: radius.l,
    backgroundColor: colors.surface,
  },
  sketch: { width: SKETCH, height: SKETCH },
  facts: { flex: 1, gap: 2 },
});
