import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import { REMINDER_WORDS } from '@/features/reminders/words';
import { Group, Stepper, StepperRow } from '@/features/settings/Row';
import { formatMinute } from '@/logic/dates';
import {
  MOST_PER_DAY,
  QUIET_FROM_LIMITS,
  QUIET_TO_LIMITS,
  REMINDERS,
  reminderText,
  TIME_STEP,
  wakingLimits,
  wakingMinute,
  type Reminder,
  type ReminderSetting,
} from '@/logic/reminders';
import {
  getPermission,
  openPermissionSettings,
  requestPermission,
  type PermissionState,
} from '@/services/permissions';
import { tryReminder } from '@/services/reminders';
import { useApp } from '@/store/app';
import { refreshReminders, todayFacts, useReminders } from '@/store/reminders';
import { colors, radius, space } from '@/theme';

/** The phone's own permission, checked again when coming back from its settings. */
function useNotificationPermission() {
  const [state, setState] = useState<PermissionState | null>(null);
  useEffect(() => {
    let mounted = true;
    const read = async () => {
      const found = await getPermission('notifications');
      if (mounted) setState(found);
    };
    void read();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void read();
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);
  const ask = async () => {
    if (state === 'askable') setState(await requestPermission('notifications'));
    else await openPermissionSettings('notifications');
    await refreshReminders();
  };
  return { state, ask };
}

export default function Reminders() {
  const insets = useSafeAreaInsets();
  const { settings, change } = useReminders();
  const { quietFrom, quietTo } = useApp((state) => state.settings);
  const diet = useApp((state) => state.profile?.diet ?? 'veg');
  const updateSettings = useApp((state) => state.updateSettings);
  const permission = useNotificationPermission();
  const [note, setNote] = useState<string | null>(null);
  const quiet = { from: quietFrom, to: quietTo };

  const attempt = (action: Promise<unknown>) => {
    setNote(null);
    action.catch((error: unknown) => {
      console.error('Could not change reminders', error);
      setNote('That didn’t work. Please try again.');
    });
  };
  const save = (kind: Reminder, patch: Partial<ReminderSetting>) => attempt(change(kind, patch));

  const tryOne = () => {
    const kind = REMINDERS.find((each) => settings[each].enabled) ?? 'water';
    const facts = todayFacts(new Date());
    // Tomorrow's words don't depend on how today is going.
    const text =
      facts && (kind === 'meal' || kind === 'water' || kind === 'recap')
        ? reminderText(kind, { ahead: 1, turn: Math.floor(Math.random() * 6), today: facts, diet })
        : { title: 'This is how it looks', body: 'One short line, then Taal is quiet again.' };
    attempt(tryReminder(kind, text).then(() => setNote('Sent. It should be at the top of your screen now.')));
  };

  const off = permission.state !== null && permission.state !== 'granted';
  return (
    <Screen title="Reminders" corner={{ label: 'Done', onPress: () => router.back() }}>
      <Txt color="muted">
        {`${MOST_PER_DAY} a day at most. Each one skips itself when it’s already done, and a week without opening Taal stops them all.`}
      </Txt>

      {off && (
        <View style={styles.notice}>
          <Txt variant="strong">Taal isn’t allowed to remind you</Txt>
          <Txt>
            {permission.state === 'unavailable'
              ? 'This phone didn’t say whether reminders are allowed.'
              : 'Nothing below will show until you allow it.'}
          </Txt>
          <Button
            kind="quiet"
            label={permission.state === 'askable' ? 'Allow reminders' : 'Open phone settings'}
            onPress={() => attempt(permission.ask())}
          />
        </View>
      )}
      {note && <Txt accessibilityLiveRegion="polite">{note}</Txt>}

      <View style={styles.list}>
        {REMINDERS.map((kind) => {
          const { name, when } = REMINDER_WORDS[kind];
          const { enabled, minute } = settings[kind];
          const shown = wakingMinute(minute, quiet);
          return (
            <View key={kind} style={styles.card}>
              <View style={styles.top}>
                <View style={styles.words}>
                  <Txt variant="heading" color={enabled ? 'text' : 'muted'}>
                    {name}
                  </Txt>
                  <Txt variant="small" color="muted">
                    {when}
                  </Txt>
                </View>
                <Toggle label={name} value={enabled} onChange={(next) => save(kind, { enabled: next })} />
              </View>
              {enabled && kind !== 'awake' && (
                <Stepper
                  label={`${name} time`}
                  value={shown}
                  text={formatMinute(shown)}
                  {...wakingLimits(quiet)}
                  step={TIME_STEP}
                  onChange={(next) => save(kind, { minute: next })}
                />
              )}
            </View>
          );
        })}
      </View>

      <Group title="Quiet hours">
        <StepperRow
          label="From"
          value={quietFrom}
          text={formatMinute(quietFrom)}
          {...QUIET_FROM_LIMITS}
          step={TIME_STEP}
          onChange={(next) => attempt(updateSettings({ quietFrom: next }))}
        />
        <StepperRow
          label="Until"
          value={quietTo}
          text={formatMinute(quietTo)}
          {...QUIET_TO_LIMITS}
          step={TIME_STEP}
          onChange={(next) => attempt(updateSettings({ quietTo: next }))}
        />
      </Group>

      {!off && <Button kind="quiet" label="Send me one now" onPress={tryOne} />}
      <Txt variant="small" color="muted" style={{ paddingBottom: insets.bottom }}>
        Android may bring one a few minutes late to save battery. Reminders are made on this phone.
        They show on your lock screen the way your phone’s settings allow.
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  notice: { borderRadius: radius.l, backgroundColor: colors.raised, padding: space.l, gap: space.xs },
  list: { gap: space.s },
  card: {
    borderRadius: radius.l,
    backgroundColor: colors.surface,
    padding: space.m + space.xs,
    gap: space.m,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  words: { flex: 1, gap: 2 },
});
