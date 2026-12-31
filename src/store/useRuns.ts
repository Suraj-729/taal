import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getDb } from '@/db/client';
import { getRuns } from '@/db/runQueries';
import type { Run } from '@/db/types';

const PAGE = 15;

interface Runs {
  status: 'loading' | 'ready' | 'error';
  runs: readonly Run[];
  hasMore: boolean;
}

/** Finished runs, newest first, read again each time the screen is shown. */
export function useRuns() {
  const [shown, setShown] = useState(PAGE);
  const [state, setState] = useState<Runs>({ status: 'loading', runs: [], hasMore: false });

  const load = useCallback(async () => {
    try {
      // One extra tells whether there is more to show.
      const found = await getRuns(await getDb(), shown + 1);
      setState({ status: 'ready', runs: found.slice(0, shown), hasMore: found.length > shown });
    } catch (error) {
      console.error('Could not read runs', error);
      setState((current) => ({ ...current, status: 'error' }));
    }
  }, [shown]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return { ...state, reload: load, showMore: () => setShown((n) => n + PAGE) };
}
