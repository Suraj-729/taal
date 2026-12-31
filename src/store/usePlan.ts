import { makePlan, type Plan } from '@/logic/plan';
import type { Targets } from '@/logic/targets';

import { useApp } from './app';
import { useDay } from './day';
import { useNow } from './useNow';

/** Everything worked out from the saved profile and latest weight. Null before onboarding. */
export function usePlan(): Plan | null {
  const profile = useApp((state) => state.profile);
  const settings = useApp((state) => state.settings);
  const kg = useApp((state) => state.weights[0]?.kg);
  const steps = useDay((state) => state.steps);
  const runs = useDay((state) => state.runs);
  const now = useNow();

  if (!profile || kg === undefined) return null;
  return makePlan({ profile, settings, kg, steps, runs, now });
}

/** Targets for a day without any activity: the steady line past days can be drawn against. */
export function useRestTargets(): Targets | null {
  const profile = useApp((state) => state.profile);
  const settings = useApp((state) => state.settings);
  const kg = useApp((state) => state.weights[0]?.kg);
  const now = useNow();

  if (!profile || kg === undefined) return null;
  return makePlan({ profile, settings, kg, steps: 0, runs: [], now }).targets;
}
