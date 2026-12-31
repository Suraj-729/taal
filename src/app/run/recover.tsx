import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { SlabFrame } from '@/components/Slab';
import { Txt } from '@/components/Txt';
import { RunStats } from '@/features/run/RunStats';
import { formatClock, formatDay, localDay } from '@/logic/dates';
import { formatDuration, formatKm } from '@/logic/run';
import { getGpsStatus } from '@/services/gps';
import { useRun } from '@/store/run';
import { colors, GUTTER, space } from '@/theme';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/run'));

/** Shown when the app opens and finds a run that never got finished. */
export default function Recover() {
  const insets = useSafeAreaInsets();
  const { interrupted, continueInterrupted, finishInterrupted, deleteInterrupted } = useRun();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [moved, setMoved] = useState(false);
  const [today] = useState(() => localDay(new Date()));

  const gone = interrupted === null;
  useEffect(() => {
    if (gone && !moved) leave();
  }, [gone, moved]);

  const last = interrupted?.points.at(-1);
  if (!interrupted || !last) return null;
  const { startedAt } = interrupted;
  const time = formatDuration(last.movingMs);

  const attempt = async (action: () => Promise<void>, sorry: string) => {
    setProblem(null);
    setBusy(true);
    setMoved(true);
    try {
      await action();
    } catch (error) {
      console.error('Could not recover the run', error);
      setMoved(false);
      setProblem(sorry);
    } finally {
      setBusy(false);
    }
  };

  const carryOn = () =>
    attempt(async () => {
      if ((await getGpsStatus()) !== 'ready') throw new Error('GPS is not ready');
      await continueInterrupted();
      router.replace('/run/live');
    }, 'GPS isn’t ready. Check that location is on and allowed for Taal, then try again.');

  const finish = () =>
    attempt(async () => {
      const id = await finishInterrupted();
      if (id === null) leave();
      else router.replace({ pathname: '/run/[id]', params: { id, fresh: '1' } });
    }, 'That didn’t save. The run is still here. Please try again.');

  const remove = () =>
    Alert.alert('Delete this run?', 'Everything recorded so far will be gone for good.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          void attempt(async () => {
            await deleteInterrupted();
            leave();
          }, 'That didn’t work. The run is still here.'),
      },
    ]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.m }]}>
      <View style={styles.text}>
        <Txt variant="title" accessibilityRole="header">
          Your run is safe
        </Txt>
        <Txt color="muted">
          {`Taal stopped in the middle of it. Everything up to ${formatClock(last.at)} was saved.`}
        </Txt>
        <SlabFrame first last tone="move">
          <RunStats
            km={formatKm(last.distanceM)}
            kmSize={104}
            statSize={42}
            stats={[
              { name: 'Moving time', value: time, spoken: `Moving time ${time}` },
            ]}
          />
          <Txt color="ink">{`${formatDay(localDay(new Date(startedAt)), today)}, ${formatClock(startedAt)}`}</Txt>
        </SlabFrame>
        {problem && <Txt accessibilityLiveRegion="assertive">{problem}</Txt>}
      </View>
      <View style={styles.actions}>
        <Button label="Finish and save" busy={busy} onPress={() => void finish()} />
        <Button kind="quiet" label="Keep running" disabled={busy} onPress={() => void carryOn()} />
        <Button kind="quiet" label="Delete it" disabled={busy} onPress={remove} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.base, paddingHorizontal: GUTTER },
  text: { flex: 1, gap: space.l },
  actions: { gap: space.s },
});
