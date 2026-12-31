import { useLowPowerMode } from 'expo-battery';
import { useNetworkState } from 'expo-network';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, BackHandler, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { HoldButton } from '@/components/HoldButton';
import { InkButton } from '@/components/InkButton';
import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { Countdown } from '@/features/run/Countdown';
import { LiveMap } from '@/features/run/LiveMap';
import { MAP_CREDIT } from '@/features/run/mapStyle';
import { RunStats } from '@/features/run/RunStats';
import { runStatus } from '@/features/run/status';
import { recordedKcal } from '@/logic/energy';
import {
  averagePace,
  currentPace,
  formatDuration,
  formatKm,
  formatPace,
  movingMs,
  type Track,
} from '@/logic/run';
import { formatWhole } from '@/logic/units';
import { isLocationOn, turnLocationOn } from '@/services/gps';
import { useApp } from '@/store/app';
import { useRun } from '@/store/run';
import { useTick } from '@/store/useTick';
import { colors, GUTTER, radius, space, TOUCH } from '@/theme';

/** Below this a run is more likely a mis-tap than a workout. */
const TINY_M = 50;
const SHORT_SCREEN = 720;

const leave = () => (router.canGoBack() ? router.back() : router.replace('/run'));

export default function LiveRun() {
  const { phase, track, goAt, cancel, skipWait, goIfDue } = useRun();
  const insets = useSafeAreaInsets();
  /** Set while this screen is moving on by itself, so the empty state doesn't send people back. */
  const [leaving, setLeaving] = useState(false);

  const idle = phase === 'idle';
  useEffect(() => {
    if (idle && !leaving) leave();
  }, [idle, leaving]);

  const giveUp = useCallback(() => {
    cancel().catch((error: unknown) => console.warn('Could not stop GPS', error));
  }, [cancel]);

  const waiting = phase === 'locating' || phase === 'countdown';
  useEffect(() => {
    if (!waiting) return; // during a run, back just returns to the tabs and recording goes on
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      giveUp();
      return true;
    });
    return () => subscription.remove();
  }, [waiting, giveUp]);

  if (track) return <Recording track={track} onLeaving={setLeaving} />;
  if (idle) return <View style={styles.screen} />; // on the way to another screen

  return (
    <View style={[styles.waiting, { paddingTop: insets.top, paddingBottom: insets.bottom + space.m }]}>
      {phase === 'countdown' && goAt !== null ? (
        <Countdown goAt={goAt} onDue={goIfDue} />
      ) : (
        <Animated.View entering={FadeIn.duration(200)} style={styles.finding}>
          <Txt variant="title" accessibilityRole="header">
            Finding you
          </Txt>
          <Txt color="muted">
            Stand where you can see the sky. This usually takes a few seconds. You can lock the
            phone and the run will still start.
          </Txt>
        </Animated.View>
      )}
      <View style={styles.waitActions}>
        {phase === 'locating' && (
          <Button kind="quiet" label="Start without waiting" onPress={skipWait} />
        )}
        <Button kind="quiet" label="Cancel" onPress={giveUp} />
      </View>
    </View>
  );
}

function Recording({ track, onLeaving }: { track: Track; onLeaving: (leaving: boolean) => void }) {
  const { points, here, saveFailed, gpsFailed, phase, pause, resume, finish, discard } = useRun();
  const kg = useApp((state) => state.weights[0]?.kg ?? 0);
  const streets = useApp((state) => state.settings.streetMap);
  const batterySaver = useLowPowerMode();
  const { isInternetReachable } = useNetworkState();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const paused = track.pause?.kind === 'manual';
  const now = useTick(!paused);
  const [problem, setProblem] = useState<string | null>(null);

  const heardAt = here?.at ?? null;
  const status = runStatus({
    track,
    now,
    heardAt,
    saveFailed,
    gpsFailed,
    // Only worth asking the phone when readings have dried up.
    locationOn: heardAt !== null && now - heardAt < 5000 ? true : isLocationOn(),
    batterySaver,
    streets,
    online: isInternetReachable !== false,
  });

  const metres = track.last?.distanceM ?? 0;
  const runM = track.last?.runM ?? 0;
  const time = formatDuration(movingMs(track, now));
  const pace = formatPace(currentPace(track, now));
  const average = formatPace(averagePace(metres, movingMs(track, now)));
  const kcal = formatWhole(recordedKcal(kg, runM, metres - runM));
  const spokenPace = (value: string) => (value === '–' ? 'not known yet' : `${value} per kilometre`);
  const small = height < SHORT_SCREEN;

  const save = async () => {
    setProblem(null);
    onLeaving(true);
    try {
      const id = await finish();
      router.replace({ pathname: '/run/[id]', params: { id, fresh: '1' } });
    } catch (error) {
      console.error('Could not finish the run', error);
      onLeaving(false);
      setProblem('That didn’t save. Your run is still here. Free up some space, then try again.');
    }
  };

  const throwAway = () => {
    discard().catch((error: unknown) => {
      console.error('Could not delete the run', error);
      setProblem('That didn’t work. Please try again.');
    });
  };

  const end = () => {
    if (metres >= TINY_M) {
      void save();
      return;
    }
    Alert.alert('That was a short one', 'There is hardly any distance in this run.', [
      { text: 'Delete it', style: 'destructive', onPress: throwAway },
      { text: 'Save it', onPress: () => void save() },
      { text: 'Keep going', style: 'cancel', onPress: resume },
    ]);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.map}>
        {here && <LiveMap points={points} here={here} streets={streets} />}
        <View style={[styles.over, { paddingTop: insets.top + space.s }]}>
          <Press accessibilityLabel="Back to Taal. The run keeps going." onPress={leave} style={styles.back}>
            <Txt variant="strong">Back</Txt>
          </Press>
          <View accessibilityLiveRegion="polite" style={styles.statusRoom}>
            {status && (
              <Animated.View
                key={status.text}
                entering={FadeIn.duration(200)}
                exiting={FadeOut.duration(150)}
                style={styles.status}>
                <Txt variant="strong">{status.text}</Txt>
                {status.fix === 'location' && (
                  <Press
                    onPress={() => {
                      turnLocationOn().catch((error: unknown) => console.warn('Location stayed off', error));
                    }}
                    style={styles.fix}>
                    <Txt variant="strong" style={styles.fixText}>
                      Turn it on
                    </Txt>
                  </Press>
                )}
              </Animated.View>
            )}
          </View>
        </View>
        {here && streets && (
          <Txt variant="small" color="muted" maxFontSizeMultiplier={1.2} style={styles.credit}>
            {MAP_CREDIT}
          </Txt>
        )}
      </View>

      <Animated.View
        entering={FadeInDown.duration(250)}
        style={[styles.panel, { paddingBottom: insets.bottom + space.m }]}>
        <RunStats
          km={formatKm(metres)}
          kmSize={small ? 100 : 128}
          statSize={small ? 34 : 42}
          stats={[
            { name: 'Time', value: time, spoken: `Time ${time}` },
            { name: 'Pace now, per km', value: pace, spoken: `Pace now ${spokenPace(pace)}` },
            { name: 'Average, per km', value: average, spoken: `Average pace ${spokenPace(average)}` },
            { name: 'kcal, about', value: kcal, spoken: `About ${kcal} calories` },
          ]}
        />
        {problem && (
          <Txt color="ink" accessibilityLiveRegion="assertive">
            {problem}
          </Txt>
        )}
        {paused ? (
          <View style={styles.controls}>
            <InkButton
              label={phase === 'finishing' ? 'Saving' : 'Resume'}
              disabled={phase === 'finishing'}
              onPress={resume}
            />
            <HoldButton
              label="Hold to finish"
              confirmTitle="Finish this run?"
              confirmBody="It will be saved with the distance and time so far."
              confirmAction="Finish"
              onComplete={end}
            />
          </View>
        ) : (
          <View style={styles.controls}>
            <InkButton label="Pause" onPress={pause} />
          </View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.base },
  waiting: { flex: 1, backgroundColor: colors.base, paddingHorizontal: GUTTER },
  finding: { flex: 1, justifyContent: 'center', gap: space.m },
  waitActions: { gap: space.s },
  map: { flex: 1, minHeight: 140, backgroundColor: colors.surface },
  over: { flexDirection: 'row', alignItems: 'flex-start', gap: space.s, paddingHorizontal: GUTTER },
  back: {
    minHeight: TOUCH,
    paddingHorizontal: space.m + space.xs,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.base,
  },
  statusRoom: { flex: 1, alignItems: 'flex-end' },
  status: {
    minHeight: TOUCH,
    justifyContent: 'center',
    borderRadius: radius.m,
    backgroundColor: colors.base,
    paddingHorizontal: space.m,
    paddingVertical: space.s + 2,
  },
  fix: { minHeight: TOUCH, justifyContent: 'center' },
  fixText: { textDecorationLine: 'underline' },
  credit: {
    position: 'absolute',
    left: space.m,
    right: space.m,
    bottom: radius.xl + space.xs,
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
  panel: {
    marginTop: -radius.xl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.move,
    paddingHorizontal: GUTTER + space.l - space.m,
    paddingTop: space.m,
    gap: space.m,
  },
  controls: { gap: space.s },
});
