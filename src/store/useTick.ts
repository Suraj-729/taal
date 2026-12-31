import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** The current time, once a second while running is true and the app is in front. */
export function useTick(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') tick();
    });
    const timer = running ? setInterval(tick, 1000) : undefined;
    return () => {
      subscription.remove();
      clearInterval(timer);
    };
  }, [running]);
  return now;
}
