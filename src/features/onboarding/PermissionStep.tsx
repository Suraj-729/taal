import { StyleSheet, View } from 'react-native';

import { Txt } from '@/components/Txt';
import type { PermissionId, PermissionState } from '@/services/permissions';
import { colors, radius, space, type ColorName } from '@/theme';

import { PERMISSION_COPY } from './permissionCopy';

const TONE: Record<PermissionId, ColorName> = {
  location: 'move',
  steps: 'move',
  notifications: 'text',
};

interface Props {
  id: PermissionId;
  state: PermissionState;
  /** True once the system prompt has been answered in this visit. */
  asked: boolean;
}

/** Says what a permission is for before the system asks for it. */
export function PermissionStep({ id, state, asked }: Props) {
  const copy = PERMISSION_COPY[id];
  let status: string | null = null;
  if (state === 'granted') status = 'Allowed. You’re set.';
  else if (state === 'unavailable') status = 'This phone doesn’t offer this, so there is nothing to allow.';
  else if (asked || state === 'blocked') status = copy.ifDenied;

  return (
    <View style={styles.step}>
      <Txt variant="title" accessibilityRole="header">
        {copy.title}
      </Txt>
      <View style={[styles.slab, { backgroundColor: colors[TONE[id]] }]}>
        <Txt variant="heading" color="ink">
          {copy.why}
        </Txt>
        <Txt color="ink">{copy.promise}</Txt>
      </View>
      <View accessibilityLiveRegion="polite" style={styles.status}>
        {status && <Txt>{status}</Txt>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  step: { flexGrow: 1, gap: space.l },
  slab: { borderRadius: radius.xl, padding: space.l, gap: space.m },
  status: { minHeight: 48 },
});
