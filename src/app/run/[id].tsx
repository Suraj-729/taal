import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { useFont } from '@shopify/react-native-skia';
import { useNetworkState } from 'expo-network';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { SlabFrame } from '@/components/Slab';
import { StateScreen } from '@/components/StateScreen';
import { Txt } from '@/components/Txt';
import { getDb } from '@/db/client';
import { deleteRun, fillFastestKm, getPoints, getRun, getRunBests } from '@/db/runQueries';
import type { Db, Run } from '@/db/types';
import { Records } from '@/features/run/Records';
import { RouteMap } from '@/features/run/RouteMap';
import { RunStats } from '@/features/run/RunStats';
import { LONG_GAP_MS } from '@/features/run/ScreenOffTip';
import { shareCard } from '@/features/run/shareCard';
import { Splits } from '@/features/run/Splits';
import { formatClock, formatDay, localDay } from '@/logic/dates';
import {
  averagePace,
  buildSplits,
  formatDuration,
  formatKm,
  formatPace,
  type RunPoint,
} from '@/logic/run';
import { formatWhole } from '@/logic/units';
import { useApp } from '@/store/app';
import { useDay } from '@/store/day';
import { colors, GUTTER, space } from '@/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/run'));

type Loaded =
  | { status: 'loading' | 'error' | 'missing' }
  | { status: 'ready'; run: Run; points: RunPoint[]; records: string[] };

/** What this run did better than every one before it. A first run has nothing to beat. */
async function recordsOf(db: Db, run: Run): Promise<string[]> {
  await fillFastestKm(db);
  const before = await getRunBests(db, run.id);
  const records = [];
  if (before.longest && run.distanceM > before.longest.distanceM) records.push('Your longest run yet');
  const fastest = before.fastest?.fastestKmMs;
  if (fastest && run.fastestKmMs && run.fastestKmMs < fastest) records.push('Your fastest km yet');
  return records;
}

export default function RunSummary() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const [state, setState] = useState<Loaded>({ status: 'loading' });

  const load = useCallback(async () => {
    try {
      const db = await getDb();
      const run = await getRun(db, Number(id));
      if (!run) {
        setState({ status: 'missing' });
        return;
      }
      const points = await getPoints(db, run.id);
      setState({ status: 'ready', run, points, records: fresh === '1' ? await recordsOf(db, run) : [] });
    } catch (error) {
      console.error('Could not open the run', error);
      setState({ status: 'error' });
    }
  }, [id, fresh]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set once the database answers
    void load();
  }, [load]);

  switch (state.status) {
    case 'loading':
      return (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.text} accessibilityLabel="Opening your run" />
        </View>
      );
    case 'missing':
      return (
        <StateScreen
          title="That run isn’t here"
          body="It may have been deleted."
          action={{ label: 'Back to runs', onPress: close }}
        />
      );
    case 'error':
      return (
        <StateScreen
          title="This run didn’t open"
          body="It is still saved on this phone."
          action={{ label: 'Try again', onPress: () => void load() }}
        />
      );
    case 'ready':
      return (
        <Summary
          run={state.run}
          points={state.points}
          records={state.records}
          fresh={fresh === '1'}
        />
      );
  }
}

interface SummaryProps {
  run: Run;
  points: RunPoint[];
  records: string[];
  fresh: boolean;
}

function Summary({ run, points, records, fresh }: SummaryProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const name = useApp((state) => state.profile?.name);
  const streetMap = useApp((state) => state.settings.streetMap);
  const { isInternetReachable } = useNetworkState();
  const huge = useFont(BricolageGrotesque_800ExtraBold, 330);
  const line = useFont(BricolageGrotesque_800ExtraBold, 60);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [today] = useState(() => localDay(new Date()));

  const splits = buildSplits(points);
  const km = formatKm(run.distanceM);
  const time = formatDuration(run.movingMs);
  const pace = formatPace(averagePace(run.distanceM, run.movingMs));
  const kcal = formatWhole(run.kcal);
  const steps = formatWhole(run.steps);
  const date = formatDay(run.day, today);
  const clock = formatClock(run.startedAt);
  const mapWidth = width - 2 * GUTTER;

  const share = async () => {
    if (!huge || !line) return;
    setProblem(null);
    setBusy(true);
    try {
      await shareCard({ run, points, fonts: { huge, line } });
    } catch (error) {
      console.error('Could not share the run', error);
      setProblem('The card didn’t open. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete this run?', 'Its route, times and calories will be gone for good.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          (async () => {
            await deleteRun(await getDb(), run.id);
            void useDay.getState().refresh();
            close();
          })().catch((error: unknown) => {
            console.error('Could not delete the run', error);
            setProblem('That didn’t work. The run is still here.');
          });
        },
      },
    ]);

  return (
    <Screen
      title={fresh ? `Nice one${name ? `, ${name}` : ''}` : date}
      corner={{ label: 'Done', onPress: close }}
      footer={
        points.length > 1 && (
          <View style={{ paddingBottom: insets.bottom + space.m }}>
            <Button label="Share" busy={busy || !huge || !line} onPress={() => void share()} />
          </View>
        )
      }>
      <View>
        <Txt color="muted">{fresh ? `${date}, ${clock}` : `Started at ${clock}`}</Txt>
        {records.length > 0 && <Records records={records} />}
      </View>
      {problem && <Txt accessibilityLiveRegion="assertive">{problem}</Txt>}
      {points.length > 1 && (
        <RouteMap
          points={points}
          width={mapWidth}
          height={Math.round(mapWidth * 0.95)}
          streets={streetMap && isInternetReachable !== false}
          label={`Your route, ${km} kilometres`}
        />
      )}
      <SlabFrame first last tone="move">
        <RunStats
          km={km}
          kmSize={112}
          statSize={42}
          rollIn
          stats={[
            { name: 'Moving time', value: time, spoken: `Moving time ${time}` },
            {
              name: 'Average, per km',
              value: pace,
              spoken: pace === '–' ? 'Too short for a pace' : `Average pace ${pace} per kilometre`,
            },
            { name: 'kcal, about', value: kcal, spoken: `About ${kcal} calories` },
            { name: 'Steps, about', value: steps, spoken: `About ${steps} steps` },
          ]}
        />
      </SlabFrame>
      {run.longestGapMs >= LONG_GAP_MS && (
        <Txt color="muted">
          {`GPS went quiet for ${formatDuration(run.longestGapMs)} during this run. That part is a straight line, so the real distance may be a little longer.`}
        </Txt>
      )}
      {splits.length > 0 && (
        <View style={styles.splits}>
          <Txt variant="heading" accessibilityRole="header">
            Each km
          </Txt>
          <Splits splits={splits} />
        </View>
      )}
      <Txt variant="small" color="muted">
        Distance comes from GPS and calories are an estimate, not medical advice. The share card
        shows the shape of your route with no map or place names.
      </Txt>
      <Button kind="quiet" label="Delete this run" onPress={remove} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.base, justifyContent: 'center' },
  splits: { gap: space.m },
});
