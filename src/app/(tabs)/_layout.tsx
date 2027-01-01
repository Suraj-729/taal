import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useCallback, useEffect } from 'react';

import { TabBar } from '@/components/TabBar';
import { getLostPhoto } from '@/services/foodPhoto';
import { useReminderTap } from '@/services/reminders';
import { usePhotoAi } from '@/store/photoAi';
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

/** Opens the screen a tapped reminder is about. A run in progress keeps its screen. */
function useOpenReminder() {
  useReminderTap(
    useCallback((kind) => {
      if (useRun.getState().phase !== 'idle') return;
      switch (kind) {
        case 'meal':
          return router.push('/food/add');
        case 'water':
          return router.dismissTo({ pathname: '/', params: { show: 'water' } });
        case 'awake':
        case 'protein':
          return router.dismissTo('/food');
        case 'recap':
          return router.dismissTo('/progress');
        default:
          return router.dismissTo('/');
      }
    }, []),
  );
}

/** Android may close Taal while the camera is open. The photo is then waiting when it comes back. */
function useLostPhoto() {
  useEffect(() => {
    getLostPhoto()
      .then((uri) => {
        if (!uri) return;
        usePhotoAi.setState({ waiting: uri });
        router.push('/food/photo');
      })
      .catch((error: unknown) => console.warn('Could not look for a waiting photo', error));
  }, []);
}

export default function TabsLayout() {
  useUnfinishedRun();
  useOpenReminder();
  useLostPhoto();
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
