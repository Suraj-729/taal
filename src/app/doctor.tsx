import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Toggle } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import { getDb } from '@/db/client';
import { getDayStats } from '@/db/progressQueries';
import { SYMPTOM_WORDS } from '@/features/cycle/words';
import { doctorHtml, PAPER } from '@/features/doctor/html';
import { localDay } from '@/logic/dates';
import { firstDayOf, makeDoctorPage, PARTS, QUESTIONS_MAX, type Part, type Section, type Stretch } from '@/logic/doctor';
import type { DayStats } from '@/logic/progress';
import { canSaveFiles, savePage, sendPage } from '@/services/files';
import { useApp } from '@/store/app';
import { useCycle, useDiaryScreen } from '@/store/cycle';
import { useNow } from '@/store/useNow';
import { usePlan } from '@/store/usePlan';
import { colors, fonts, radius, space } from '@/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

const STRETCH_CHOICES: readonly { value: Stretch; label: string }[] = [
  { value: 3, label: '3 months' },
  { value: 6, label: '6 months' },
  { value: 12, label: 'A year' },
];
const PART_WORDS: Record<Part, { name: string; what: string }> = {
  cycle: { name: 'Cycle', what: 'Periods, cycle lengths and how you felt' },
  activity: { name: 'Moving', what: 'Steps and runs' },
  food: { name: 'Food', what: 'Averages of what you wrote down' },
  weight: { name: 'Weight', what: 'Only if you want it there' },
};
/** Weight waits to be asked for. */
const AT_FIRST: readonly Part[] = ['cycle', 'activity', 'food'];

/** The year behind us, for whichever stretch gets picked. */
function useYear(today: string): readonly DayStats[] | 'failed' | null {
  const [days, setDays] = useState<readonly DayStats[] | 'failed' | null>(null);
  useEffect(() => {
    let mounted = true;
    (async () => getDayStats(await getDb(), firstDayOf(today, 12), today))()
      .then((found) => mounted && setDays([...found.values()]))
      .catch((error: unknown) => {
        console.error('Could not read the year', error);
        if (mounted) setDays('failed');
      });
    return () => {
      mounted = false;
    };
  }, [today]);
  return days;
}

function Preview({ section }: { section: Section }) {
  return (
    <View style={styles.preview}>
      {section.facts.map(({ label, value }) => (
        <View key={label} accessible style={styles.fact}>
          <Txt variant="small" color="muted">
            {label}
          </Txt>
          <Txt variant="strong">{value}</Txt>
        </View>
      ))}
      {section.symptoms && section.symptoms.length > 0 && (
        <View accessible style={styles.fact}>
          <Txt variant="small" color="muted">
            Noticed, in days
          </Txt>
          <Txt variant="strong">
            {section.symptoms.map(({ symptom, days }) => `${SYMPTOM_WORDS[symptom]} ${days}`).join(', ')}
          </Txt>
        </View>
      )}
    </View>
  );
}

/** One page to take along: what was written down, as much of it as the person wants to show. */
export default function DoctorPage() {
  const insets = useSafeAreaInsets();
  const today = localDay(useNow());
  const plan = usePlan();
  const { profile, settings, weights } = useApp();
  const { status, diary, open } = useCycle();
  const year = useYear(today);
  const [stretch, setStretch] = useState<Stretch>(6);
  const [parts, setParts] = useState<ReadonlySet<Part>>(() => new Set(AT_FIRST));
  const [questions, setQuestions] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const unlocked = status === 'open';
  useDiaryScreen(unlocked);
  if (!plan || !profile) return null; // the root layout only opens this once both exist

  const page = makeDoctorPage({
    today,
    stretch,
    name: profile.name,
    age: plan.age,
    heightCm: profile.heightCm,
    heightUnit: settings.heightUnit,
    weightUnit: settings.weightUnit,
    parts,
    diary: settings.cycleDiary && unlocked ? diary : null,
    days: Array.isArray(year) ? year : [],
    weights,
    questions,
  });
  const sectionOf = (part: Part) => page.sections.find((section) => section.part === part);

  const attempt = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setNote(null);
    try {
      setNote(await action());
    } catch (error) {
      console.error('Could not make the page', error);
      setNote('The page couldn’t be made. Please try again.');
    } finally {
      setBusy(false);
    }
  };
  const send = () =>
    attempt(async () => {
      await sendPage(doctorHtml(page), PAPER);
      return null;
    });
  const save = () =>
    attempt(async () => `Saved in your phone’s ${await savePage(doctorHtml(page), PAPER)} folder.`);

  const nothing = page.sections.length === 0 && page.questions === '';
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <Screen
        title="For your doctor"
        corner={{ label: 'Done', onPress: close }}
        footer={
          <View style={{ paddingBottom: insets.bottom + space.m }}>
            {note && <Txt accessibilityLiveRegion="assertive">{note}</Txt>}
            <Button label="Send or print" busy={busy} disabled={nothing || year === null} onPress={() => void send()} />
            {canSaveFiles() && (
              <Button kind="quiet" label="Save to Downloads" disabled={nothing || busy || year === null} onPress={() => void save()} />
            )}
          </View>
        }>
        <Txt color="muted">
          One PDF with what you wrote down. Nothing is sent until you pick an app, and anyone who gets
          the file can read it.
        </Txt>
        <Segmented label="How far back" options={STRETCH_CHOICES} value={stretch} onChange={setStretch} />
        {year === null && <ActivityIndicator color={colors.text} />}
        {year === 'failed' && <Txt>Steps, runs and food didn’t load, so they aren’t on the page.</Txt>}

        <View style={styles.list}>
          {PARTS.filter((part) => part !== 'cycle' || settings.cycleDiary).map((part) => {
            const { name, what } = PART_WORDS[part];
            const on = parts.has(part);
            const section = sectionOf(part);
            const locked = part === 'cycle' && !unlocked;
            return (
              <View key={part} style={styles.card}>
                <View style={styles.top}>
                  <View style={styles.words}>
                    <Txt variant="heading" color={on ? 'text' : 'muted'}>
                      {name}
                    </Txt>
                    <Txt variant="small" color="muted">
                      {what}
                    </Txt>
                  </View>
                  <Toggle
                    label={name}
                    value={on}
                    onChange={(next) => {
                      const changed = new Set(parts);
                      if (next) changed.add(part);
                      else changed.delete(part);
                      setParts(changed);
                    }}
                  />
                </View>
                {on && locked && (
                  <Button kind="quiet" label="Unlock it to add it" busy={status === 'opening'} onPress={() => void open()} />
                )}
                {on && section && <Preview section={section} />}
                {on && !section && !locked && year !== null && (
                  <Txt color="muted">Nothing written down in this time, so it isn’t on the page.</Txt>
                )}
              </View>
            );
          })}
        </View>

        <View style={styles.ask}>
          <Txt variant="heading">What do you want to ask?</Txt>
          <TextInput
            value={questions}
            onChangeText={setQuestions}
            multiline
            maxLength={QUESTIONS_MAX}
            placeholder="It goes on top of the page"
            placeholderTextColor={colors.muted}
            cursorColor={colors.text}
            selectionColor={colors.line}
            accessibilityLabel="What you want to ask"
            style={styles.input}
          />
          <Txt variant="small" color="muted">
            Medicines you take belong here too. Taal doesn’t keep this text.
          </Txt>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.base },
  list: { gap: space.s },
  card: { borderRadius: radius.l, backgroundColor: colors.surface, padding: space.m + space.xs, gap: space.m },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  words: { flex: 1, gap: 2 },
  preview: { gap: space.s },
  fact: {},
  ask: { gap: space.s },
  input: {
    minHeight: 120,
    borderRadius: radius.m,
    backgroundColor: colors.surface,
    padding: space.m,
    textAlignVertical: 'top',
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
});
