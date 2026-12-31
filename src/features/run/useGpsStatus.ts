import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

import { getGpsStatus, type GpsStatus } from '@/services/gps';

/** Checks again whenever the screen or the app comes back, for example from phone settings. */
export function useGpsStatus(): [GpsStatus | 'checking' | 'error', () => void] {
  const [status, setStatus] = useState<GpsStatus | 'checking' | 'error'>('checking');
  const check = useCallback(() => {
    getGpsStatus().then(setStatus, (error: unknown) => {
      console.warn('Could not check GPS', error);
      setStatus('error');
    });
  }, []);
  useFocusEffect(
    useCallback(() => {
      check();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') check();
      });
      return () => subscription.remove();
    }, [check]),
  );
  return [status, check];
}
