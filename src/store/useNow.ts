import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** The current time, refreshed when the app comes back to the front, so "today" is never stale. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => subscription.remove();
  }, []);
  return now;
}
