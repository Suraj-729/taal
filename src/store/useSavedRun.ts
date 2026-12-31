import { useCallback, useEffect, useState } from 'react';

import { getDb } from '@/db/client';
import { getPoints, getRun } from '@/db/runQueries';
import type { Run } from '@/db/types';
import type { RunPoint } from '@/logic/run';

export type SavedRun =
  | { status: 'loading' | 'error' | 'missing' }
  | { status: 'ready'; run: Run; points: RunPoint[] };

/** A finished run with its whole route. */
export function useSavedRun(id: number): SavedRun & { reload: () => void } {
  const [state, setState] = useState<SavedRun>({ status: 'loading' });
  const load = useCallback(async () => {
    try {
      const db = await getDb();
      const run = await getRun(db, id);
      setState(run ? { status: 'ready', run, points: await getPoints(db, run.id) } : { status: 'missing' });
    } catch (error) {
      console.error('Could not open the run', error);
      setState({ status: 'error' });
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set once the database answers
    void load();
  }, [load]);
  return { ...state, reload: () => void load() };
}
