import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';

import { TabBar } from '@/components/TabBar';
import { useRun } from '@/store/run';
import { colors } from '@/theme';

/** On opening, returns to a run that is still going, or offers back one that was cut short. */
function useUnfinishedRun() {
  const checkInterrupted = useRun((state) => state.checkInterrupted);
  useEffect(() => {
    if (useRun.getState().phase === 'running') {
      router.push('/run/live');
      return;
    }
    checkInterrupted()
      .then(() => {
        if (useRun.getState().interrupted) router.push('/run/recover');
      })
      .catch((error: unknown) => console.error('Could not look for an unfinished run', error));
  }, [checkInterrupted]);
}

export default function TabsLayout() {
  useUnfinishedRun();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.base } }}>
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="food" options={{ title: 'Food' }} />
      <Tabs.Screen name="run" options={{ title: 'Run' }} />
      <Tabs.Screen name="body" options={{ title: 'Body' }} />
      <Tabs.Screen name="progress" options={{ title: 'Progress' }} />
    </Tabs>
  );
}
