import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';

import { useDay } from './day';

/** Health Connect writes new steps about once a minute, so checking more often gains nothing. */
const EVERY_MS = 60_000;

/** Keeps today fresh while its screen is open and the app is in front. */
export function useDayRefresh(): void {
  const refresh = useDay((state) => state.refresh);
  useFocusEffect(
    useCallback(() => {
      void refresh();
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') void refresh();
      }, EVERY_MS);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') void refresh();
      });
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [refresh]),
  );
}
