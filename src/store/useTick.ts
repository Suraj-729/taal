import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** The current time, once a second unless told otherwise, while running is true and the app is in front. */
export function useTick(running: boolean, everyMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    const timer = running ? setInterval(tick, everyMs) : undefined;
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [running, everyMs]);
  return now;
}
