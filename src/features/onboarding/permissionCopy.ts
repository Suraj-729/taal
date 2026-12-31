import type { PermissionId } from '@/services/permissions';

export const PERMISSION_COPY: Record<
  PermissionId,
  { name: string; title: string; why: string; promise: string; ifDenied: string }
> = {
  location: {
    name: 'Location',
    title: 'Location draws your runs',
    why: 'It measures distance and pace, and draws your route on the map.',
    promise: 'It runs only after you tap Start, and you will see a notification the whole time. Routes stay on this phone.',
    ifDenied: 'No problem. Everything else works, but runs can’t be recorded until you allow it.',
  },
  steps: {
    name: 'Steps',
    title: 'Motion counts your steps',
    why: 'Your phone’s step sensor tells us how much you walked today.',
    promise: 'Step counts stay on this phone.',
    ifDenied: 'No problem. Everything else works, but steps from this phone won’t be counted until you allow it.',
  },
  notifications: {
    name: 'Reminders',
    title: 'A nudge, only if you want it',
    why: 'Short reminders to log a meal or drink some water.',
    promise: 'Four a day at most, silent from 10 pm to 7 am, and each one can be switched off.',
    ifDenied: 'No problem. No reminders, and everything else works.',
  },
};

export const PERMISSION_ORDER: readonly PermissionId[] = ['location', 'steps', 'notifications'];
