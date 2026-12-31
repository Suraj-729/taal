import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { AppState } from 'react-native';

import { useDay } from './day';
import { useFood } from './food';

/** Health Connect writes new steps about once a minute, so checking more often gains nothing. */
const EVERY_MS = 60_000;

/** Keeps today fresh while its screen is open and the app is in front. */
export function useDayRefresh(): void {
  const refreshDay = useDay((state) => state.refresh);
  const refreshFood = useFood((state) => state.refresh);
  useFocusEffect(
    useCallback(() => {
      const refresh = () => {
        void refreshDay();
        void refreshFood();
      };
      refresh();
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') refresh();
      }, EVERY_MS);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') refresh();
      });
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [refreshDay, refreshFood]),
  );
}
