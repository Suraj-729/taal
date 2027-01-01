import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { HoldButton } from '@/components/HoldButton';
import { RollingNumber } from '@/components/RollingNumber';
import { Screen } from '@/components/Screen';
import { Toggle } from '@/components/Toggle';
import { Txt } from '@/components/Txt';
import { Calendar } from '@/features/cycle/Calendar';
import { CycleIntro } from '@/features/cycle/CycleIntro';
import { DayPanel } from '@/features/cycle/DayPanel';
import { PastCycles } from '@/features/cycle/PastCycles';
import { nextWords, WORTH_WORDS } from '@/features/cycle/words';
import { findCycles, findPeriods, monthOf, nextPeriod, worthTelling } from '@/logic/cycle';
import { daysBetween, formatDay, localDay } from '@/logic/dates';
import { useApp } from '@/store/app';
import { useCycle, useDiaryScreen } from '@/store/cycle';
import { useNow } from '@/store/useNow';
import { colors, radius, space } from '@/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/body'));
/** Longer than this is more likely a wrong tap than a period. */
const MOST_AT_ONCE = 14;

/** The cycle diary: turned on, unlocked, and read. */
export default function CyclePage() {
  const on = useApp((state) => state.settings.cycleDiary);
  const status = useCycle((state) => state.status);
  const open = useCycle((state) => state.open);
  useDiaryScreen(on);
  useEffect(() => {
    if (on) void open();
  }, [on, open]);

  if (!on) return <CycleIntro onClose={close} />;
  return status === 'open' ? <Diary /> : <Door />;
}

/** Everything that can stand between somebody and their diary. */
function Door() {
  const insets = useSafeAreaInsets();
  const { status, open, erase } = useCycle();
  const [failed, setFailed] = useState(false);
  const lost = status === 'lost';
  const words = {
    closed: { title: 'Your diary is locked', body: 'Use your fingerprint or your phone’s PIN.' },
    opening: { title: 'Opening', body: '' },
    open: { title: '', body: '' },
    error: { title: 'Your diary didn’t open', body: 'Nothing was deleted. Please try again.' },
    lost: {
      title: 'This phone can’t open your diary',
      body: 'The key for it is missing, so it can’t be read here any more. If you saved a copy with your diary in it, bring that back in Settings. Otherwise you can start a new one.',
    },
  }[status];
  return (
    <Screen
      title="Cycle diary"
      corner={{ label: 'Close', onPress: close }}
      footer={
        <View style={{ paddingBottom: insets.bottom + space.m }}>
          {failed && <Txt accessibilityLiveRegion="assertive">That didn’t work. Please try again.</Txt>}
          {lost ? (
            <HoldButton
              label="Hold to start over"
              confirmTitle="Start over?"
              confirmBody="The diary that can’t be opened will be deleted for good."
              confirmAction="Start over"
              onComplete={() => void erase().catch(() => setFailed(true))}
            />
          ) : (
            <Button label={status === 'error' ? 'Try again' : 'Open it'} busy={status === 'opening'} onPress={() => void open()} />
          )}
        </View>
      }>
      {status === 'opening' ? (
        <ActivityIndicator color={colors.text} accessibilityLabel="Opening your diary" style={styles.wait} />
      ) : (
        <View style={styles.part}>
          <Txt variant="heading">{words.title}</Txt>
          <Txt>{words.body}</Txt>
        </View>
      )}
    </Screen>
  );
}

function Diary() {
  const insets = useSafeAreaInsets();
  const { diary, setDay, markPeriod, setLock, erase } = useCycle();
  const locked = useApp((state) => state.settings.cycleLock);
  const today = localDay(useNow());
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(monthOf(today));
  /** Marking a whole period: waiting for its first day, then for its last. */
  const [marking, setMarking] = useState<'first' | { from: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [how, setHow] = useState(false);

  const periods = findPeriods(diary);
  const cycles = findCycles(diary, periods);
  const last = periods.at(-1);
  const next = last && nextPeriod(cycles, last.start, today);
  const dayNumber = last ? String(daysBetween(last.start, today) + 1) : null;

  const attempt = (action: Promise<unknown>) => {
    setNote(null);
    action.catch((error: unknown) => {
      console.error('Could not change the diary', error instanceof Error ? error.message : error);
      setNote('That didn’t save. Please try again.');
    });
  };

  const pick = (day: string) => {
    setSelected(day);
    if (marking === null) return;
    if (marking === 'first') return setMarking({ from: day });
    const [from, to] = day < marking.from ? [day, marking.from] : [marking.from, day];
    setMarking(null);
    if (daysBetween(from, to) >= MOST_AT_ONCE) {
      return setNote(`That is more than ${MOST_AT_ONCE} days. If it’s right, mark those days one by one.`);
    }
    attempt(markPeriod(from, to));
  };

  const changeLock = (lock: boolean) =>
    attempt(
      setLock(lock).then((done) => {
        if (!done) setNote(lock ? 'Set a screen lock on your phone first, then try again.' : 'The lock is still on.');
      }),
    );

  return (
    <Screen title="Cycle diary" corner={{ label: 'Done', onPress: close }}>
      {dayNumber && next ? (
        <View>
          <Txt variant="strong" color="muted">
            Day of this cycle
          </Txt>
          <RollingNumber value={dayNumber} size={104} label={`Day ${dayNumber} of this cycle`} />
          <Txt variant="heading">{nextWords(next, today)}</Txt>
        </View>
      ) : (
        <View style={styles.part}>
          <Txt variant="heading">Start with your last period</Txt>
          <Txt color="muted">Tap Mark a whole period, then its first and last day. Older ones help too.</Txt>
        </View>
      )}

      {worthTelling(periods, today).map((each) => (
        <View key={each} style={styles.notice}>
          <Txt variant="strong">{WORTH_WORDS[each].title}</Txt>
          <Txt>{WORTH_WORDS[each].body}</Txt>
        </View>
      ))}

      <View style={styles.part}>
        <Calendar
          month={month}
          diary={diary}
          today={today}
          selected={selected}
          likely={next?.kind === 'range' ? next : null}
          onMonth={setMonth}
          onDay={pick}
        />
        {note && <Txt accessibilityLiveRegion="assertive">{note}</Txt>}
        {marking === null ? (
          <Button kind="quiet" label="Mark a whole period" onPress={() => setMarking('first')} />
        ) : (
          <View style={styles.marking}>
            <Txt variant="strong" accessibilityLiveRegion="polite" style={styles.fill}>
              {marking === 'first' ? 'Tap its first day' : `From ${formatDay(marking.from, today)}. Now tap its last day`}
            </Txt>
            <Button kind="quiet" label="Cancel" onPress={() => setMarking(null)} />
          </View>
        )}
      </View>

      <DayPanel
        title={formatDay(selected, today)}
        entry={diary[selected] ?? {}}
        onChange={(entry) => attempt(setDay(selected, entry))}
      />

      <PastCycles
        cycles={cycles}
        today={today}
        onLeaveOut={(start, leaveOut) =>
          attempt(setDay(start, { ...diary[start], leftOut: leaveOut ? true : undefined }))
        }
      />

      <View style={styles.part}>
        <Button label="Page for your doctor" onPress={() => router.push('/doctor')} />
        <Button kind="quiet" label={how ? 'Close' : 'How this works'} onPress={() => setHow(!how)} />
        {how && (
          <View style={styles.how}>
            <Txt>
              Day 1 is the first day of bleeding. Spotting doesn’t count. Taal looks at how long your
              last 12 cycles were and how much they differ. The range is right about 8 times in 10, and
              less often when your cycles differ a lot.
            </Txt>
            <Txt>
              It can’t tell when you are fertile. Don’t use it to avoid or plan a pregnancy. If you take
              hormones such as the pill, bleeding follows those and not your own cycle.
            </Txt>
            <Txt>
              See a doctor sooner if you need a new pad or tampon every hour or two, bleed between
              periods, or have strong pain.
            </Txt>
          </View>
        )}
      </View>

      <View style={[styles.part, { paddingBottom: insets.bottom }]}>
        <View style={styles.lock}>
          <View style={styles.fill}>
            <Txt variant="strong">Ask for fingerprint or PIN</Txt>
            <Txt variant="small" color="muted">
              The diary is encrypted either way.
            </Txt>
          </View>
          <Toggle label="Ask for fingerprint or PIN" value={locked} onChange={changeLock} />
        </View>
        <HoldButton
          label="Hold to delete the diary"
          confirmTitle="Delete the diary?"
          confirmBody="Everything in it is erased and it is turned off. Copies you saved stay where you put them. This can’t be undone."
          confirmAction="Delete it"
          onComplete={() => attempt(erase())}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wait: { minHeight: 160 },
  part: { gap: space.s },
  how: { gap: space.m },
  fill: { flex: 1 },
  notice: { borderRadius: radius.l, backgroundColor: colors.raised, padding: space.l, gap: space.xs },
  marking: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingLeft: space.s },
  lock: { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s },
});
