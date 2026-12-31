import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { PERMISSION_COPY, PERMISSION_ORDER } from '@/features/onboarding/permissionCopy';
import {
  getPermission,
  openPermissionSettings,
  requestPermission,
  type PermissionId,
  type PermissionState,
} from '@/services/permissions';

import { LinkRow } from './Row';

const STATE_TEXT: Record<PermissionState, string> = {
  granted: 'Allowed',
  askable: 'Tap to allow',
  blocked: 'Off, tap for settings',
  unavailable: 'Not on this phone',
};

type States = Partial<Record<PermissionId, PermissionState>>;

/** Live permission status. It re-checks when you come back from the phone's settings. */
export function PermissionRows() {
  const [states, setStates] = useState<States>({});

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      const found = await Promise.all(PERMISSION_ORDER.map(getPermission));
      if (!mounted) return;
      setStates(Object.fromEntries(PERMISSION_ORDER.map((id, i) => [id, found[i]])));
    };
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  const press = async (id: PermissionId) => {
    if (states[id] === 'askable') {
      const state = await requestPermission(id);
      setStates((all) => ({ ...all, [id]: state }));
    } else {
      await openPermissionSettings(id);
    }
  };

  return PERMISSION_ORDER.map((id) => {
    const state = states[id];
    return (
      <LinkRow
        key={id}
        label={PERMISSION_COPY[id].name}
        value={state ? STATE_TEXT[state] : 'Checking'}
        onPress={() => void press(id)}
      />
    );
  });
}
