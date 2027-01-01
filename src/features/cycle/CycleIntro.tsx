import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { useCycle } from '@/store/cycle';
import { space } from '@/theme';

/** What the diary is and who can see it, before anything is turned on. */
export function CycleIntro({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const turnOn = useCycle((state) => state.turnOn);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const start = (lock: boolean) => {
    setBusy(true);
    setProblem(null);
    turnOn(lock)
      .then((on) => {
        if (!on) setProblem('It isn’t locked yet. Set a screen lock on your phone first, or start without a lock.');
      })
      .catch((error: unknown) => {
        console.error('Could not turn on the diary', error);
        setProblem('That didn’t work. Please try again.');
      })
      .finally(() => setBusy(false));
  };

  return (
    <Screen
      title="Cycle diary"
      corner={{ label: 'Close', onPress: onClose }}
      footer={
        <View style={{ paddingBottom: insets.bottom + space.m }}>
          {problem && <Txt accessibilityLiveRegion="assertive">{problem}</Txt>}
          <Button label="Start with a lock" busy={busy} onPress={() => start(true)} />
          <Button kind="quiet" label="Start without a lock" disabled={busy} onPress={() => start(false)} />
        </View>
      }>
      <View style={styles.part}>
        <Txt variant="heading">For steady cycles and for messy ones</Txt>
        <Txt>
          Write down bleeding and how you feel. After three cycles Taal gives you a range of dates,
          wide when your body is irregular, instead of one guess.
        </Txt>
      </View>
      <View style={styles.part}>
        <Txt variant="heading">Yours alone</Txt>
        <Txt>
          The diary is encrypted on this phone. With a lock it opens only with your fingerprint or your
          phone’s PIN. It never shows up in reminders, in the widget, or in a screenshot.
        </Txt>
      </View>
      <View style={styles.part}>
        <Txt variant="heading">What it isn’t</Txt>
        <Txt>
          It can’t tell when you are fertile, so don’t use it to avoid or plan a pregnancy. It doesn’t
          say what is wrong or right with you. A doctor can, and Taal can make a page to take along.
        </Txt>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ part: { gap: space.s } });
