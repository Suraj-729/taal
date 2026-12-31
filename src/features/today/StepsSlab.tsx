import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Bar } from '@/components/Bar';
import { InkButton } from '@/components/InkButton';
import { RollingNumber } from '@/components/RollingNumber';
import { SlabFrame } from '@/components/Slab';
import { Txt } from '@/components/Txt';
import { formatWhole } from '@/logic/units';
import { openPermissionSettings } from '@/services/permissions';
import type { StepStatus } from '@/store/day';
import { colors, GUTTER, space } from '@/theme';

interface Props {
  status: StepStatus;
  steps: number;
  goal: number;
  progress: number;
  /** From walking and recorded runs together, since the step count includes both. */
  activeKcal: number;
  onAllow: () => void;
  onRetry: () => void;
}

function Message({ title, body, action }: {
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.message}>
      <Txt variant="heading" color="ink">
        {title}
      </Txt>
      <Txt color="ink">{body}</Txt>
      {action && <InkButton label={action.label} onPress={action.onPress} />}
    </View>
  );
}

export function StepsSlab(props: Props) {
  const { status, steps, goal, progress, activeKcal, onAllow, onRetry } = props;
  const { width } = useWindowDimensions();
  // Steps already stored are still true when a new reading isn't possible.
  const showCount = status === 'ready' || steps > 0;

  return (
    <SlabFrame first tone="move">
      <Txt variant="strong" color="ink">
        Steps today
      </Txt>

      {showCount && (
        <>
          <RollingNumber
            value={formatWhole(steps)}
            size={104}
            maxWidth={width - 2 * (GUTTER + space.l)}
            color="ink"
            label={`${formatWhole(steps)} of ${formatWhole(goal)} steps`}
            rollIn
          />
          <Bar progress={progress} />
          <View style={styles.facts}>
            <Txt color="ink">{`Goal ${formatWhole(goal)}`}</Txt>
            {activeKcal >= 1 && (
              <Txt color="ink">{`About ${formatWhole(activeKcal)} kcal burned`}</Txt>
            )}
          </View>
        </>
      )}

      {status === 'loading' && !showCount && (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.ink} />
          <Txt color="ink">Looking for your steps</Txt>
        </View>
      )}
      {status === 'ready' && steps === 0 && (
        <Txt color="ink">
          Nothing yet. Keep your phone in a pocket. New steps can take a minute to show up.
        </Txt>
      )}
      {status === 'off' && (
        <Message
          title="Let your phone do the counting"
          body="No watch needed. Taal only reads the count, and it stays on this phone."
          action={{ label: 'Count my steps', onPress: onAllow }}
        />
      )}
      {status === 'blocked' && (
        <Message
          title="Step counting is off"
          body="Open settings, find Taal and allow Steps. Then come back here."
          action={{ label: 'Open settings', onPress: () => void openPermissionSettings('steps') }}
        />
      )}
      {status === 'none' && (
        <Message
          title="This phone can’t count steps"
          body="It has no step sensor. Water still fills up your blob."
        />
      )}
      {status === 'error' && (
        <Message
          title="New steps didn’t load"
          body="Your saved days are safe."
          action={{ label: 'Try again', onPress: onRetry }}
        />
      )}
    </SlabFrame>
  );
}

const styles = StyleSheet.create({
  message: { gap: space.s, paddingTop: space.xs },
  loading: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 104 },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space.m,
    paddingTop: space.xs,
  },
});
