import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet } from 'react-native';

import { Txt } from '@/components/Txt';
import { BackupError, countRows, type Backup } from '@/db/backup';
import { getDb } from '@/db/client';
import { formatDay, localDay } from '@/logic/dates';
import { canSaveFiles, pickCopy, saveCopy, sendCopy } from '@/services/files';
import { useApp } from '@/store/app';
import { bringBack, COPY_PROBLEMS } from '@/store/copy';
import { diaryForCopy } from '@/store/cycle';
import { colors, space } from '@/theme';

import { Group, LinkRow } from './Row';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** The cycle diary is private, so it only joins a copy when somebody says so. Null means stop. */
const askAboutDiary = () =>
  new Promise<'with' | 'without' | null>((resolve) =>
    Alert.alert(
      'Put your cycle diary in it?',
      'The copy isn’t locked. Anyone who opens the file could read your diary.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
        { text: 'Leave it out', onPress: () => resolve('without') },
        { text: 'Put it in', onPress: () => resolve('with') },
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    ),
  );

function describe(backup: Backup, diaryHere: boolean): string {
  const day = formatDay(backup.savedOn, localDay(new Date()));
  const parts = [
    count(countRows(backup, 'runs'), 'run'),
    count(countRows(backup, 'weight_log'), 'weigh-in'),
    count(countRows(backup, 'food_log'), 'food entry').replace('entrys', 'entries'),
  ];
  const diary = backup.diary
    ? ' It brings a cycle diary too.'
    : diaryHere
      ? ' Your cycle diary isn’t in it, so that stays as it is.'
      : '';
  return `It was saved ${day === 'Today' ? 'today' : `on ${day}`} and has ${parts.join(', ')}. Everything in Taal now will be replaced by it.${diary}`;
}

/** Everything in one file: for a new phone, or before removing the app. */
export function CopyGroup() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const hasDiary = useApp((state) => state.settings.cycleDiary);

  const attempt = async (action: () => Promise<string | null>, failed: string) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      setNote(await action());
    } catch (error) {
      console.error('A copy did not work', error);
      setNote(error instanceof BackupError ? COPY_PROBLEMS[error.problem] : failed);
    } finally {
      setBusy(false);
    }
  };

  /** Null when the person stopped, or didn't unlock the diary they wanted in it. */
  const contents = async () => {
    const choice = hasDiary ? await askAboutDiary() : 'without';
    if (choice === null) return null;
    if (choice === 'without') return { diary: null };
    const diary = await diaryForCopy();
    return diary && { diary };
  };

  const save = () =>
    attempt(
      async () => {
        const chosen = await contents();
        return chosen && `Saved in your phone’s ${await saveCopy(await getDb(), chosen.diary)} folder.`;
      },
      'The copy didn’t save. Check that your phone has free space, then try again.',
    );
  const send = () =>
    attempt(async () => {
      const chosen = await contents();
      if (chosen) await sendCopy(await getDb(), chosen.diary);
      return null;
    }, 'The copy couldn’t be sent. Please try again.');
  const restore = () =>
    attempt(async () => {
      const backup = await pickCopy();
      if (!backup) return null;
      Alert.alert('Bring back this copy?', describe(backup, hasDiary), [
        { text: 'Keep what I have', style: 'cancel' },
        {
          text: 'Replace everything',
          style: 'destructive',
          onPress: () =>
            void attempt(async () => {
              await bringBack(backup);
              return null;
            }, 'That copy couldn’t be used, so nothing was changed.'),
        },
      ]);
      return null;
    }, 'That file couldn’t be read. Nothing was changed.');

  return (
    <Group title="A copy of your data">
      {canSaveFiles() && <LinkRow label="Save a copy" value="To Downloads" onPress={() => void save()} />}
      <LinkRow label="Send a copy" value="Pick an app" onPress={() => void send()} />
      <LinkRow label="Bring back a copy" value="Pick a file" onPress={() => void restore()} />
      {busy && <ActivityIndicator color={colors.text} style={styles.note} />}
      <Txt variant="small" color="muted" accessibilityLiveRegion="polite" style={styles.note}>
        {note ??
          'One file with everything, your routes too. Anyone who has it can read it, so keep it somewhere private.'}
      </Txt>
    </Group>
  );
}

const styles = StyleSheet.create({ note: { paddingTop: space.xs, paddingBottom: space.s } });
