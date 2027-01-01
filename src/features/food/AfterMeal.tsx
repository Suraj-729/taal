import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { Button } from '@/components/Button';
import { Press } from '@/components/Press';
import { RollingNumber } from '@/components/RollingNumber';
import { Segmented } from '@/components/Segmented';
import { Txt } from '@/components/Txt';
import { Stepper } from '@/features/settings/Row';
import { formatClock, startOfDay } from '@/logic/dates';
import {
  bloodSugarG,
  canAsk,
  EATEN_EARLIER_MAX_MIN,
  EATEN_STEP_MIN,
  findPattern,
  mealNow,
  mealsLike,
  oftenSleepy,
  peakWindow,
  usualSugar,
  ASK_AFTER_MS,
  type Feeling,
  type Meal,
  type MealNote,
} from '@/logic/meal';
import { formatWhole } from '@/logic/units';
import { getPermission } from '@/services/permissions';
import { useMeals } from '@/store/meals';
import { useReminders } from '@/store/reminders';
import { useTick } from '@/store/useTick';
import { colors, radius, space, TOUCH } from '@/theme';

import { mealNames, patternWords, times } from './mealWords';

const MINUTE = 60_000;
/** The line runs this far past the meal. */
const LINE_MS = 3 * 60 * MINUTE;

const FEELING_CHOICES: readonly { value: Feeling; label: string }[] = [
  { value: 'awake', label: 'Awake' },
  { value: 'normal', label: 'Normal' },
  { value: 'sleepy', label: 'Sleepy' },
];

/** The hours after a meal, with the stretch where blood sugar is often highest. */
function PeakLine({ eatenAt, now }: { eatenAt: number; now: number }) {
  const { from, to } = peakWindow(eatenAt);
  const place = (at: number) => Math.min(1, Math.max(0, (at - eatenAt) / LINE_MS)) * 100;
  return (
    <View
      accessible
      accessibilityLabel={`Blood sugar is often highest from ${formatClock(from)} to ${formatClock(to)}`}
      style={styles.peak}>
      <Txt color="muted">Blood sugar is often highest</Txt>
      <Txt variant="heading">{`${formatClock(from)} to ${formatClock(to)}`}</Txt>
      <View style={styles.line}>
        <View style={[styles.band, { left: `${place(from)}%`, width: `${place(to) - place(from)}%` }]} />
        <View style={[styles.now, { left: `${place(now)}%` }]} />
      </View>
      <View style={styles.ends}>
        <Txt variant="small" color="muted">
          {formatClock(eatenAt)}
        </Txt>
        <Txt variant="small" color="muted">
          {formatClock(eatenAt + LINE_MS)}
        </Txt>
      </View>
    </View>
  );
}

/** When it was eaten, for a meal that was logged late. */
function EatenAt({ meal, onChange }: { meal: Meal; onChange: (eatenAt: number) => void }) {
  const midnight = startOfDay(meal.day).getTime();
  const minuteOf = (at: number) => Math.floor((at - midnight) / MINUTE);
  const logged = minuteOf(meal.loggedAt);
  return (
    <Stepper
      label="eaten at"
      value={minuteOf(meal.eatenAt)}
      text={formatClock(meal.eatenAt)}
      min={Math.max(0, logged - EATEN_EARLIER_MAX_MIN)}
      max={logged}
      step={EATEN_STEP_MIN}
      onChange={(minute) => onChange(Math.min(meal.loggedAt, midnight + minute * MINUTE))}
    />
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.fact}>
      <Txt color="muted" style={styles.label}>
        {label}
      </Txt>
      <Txt variant="strong">{value}</Txt>
    </View>
  );
}

interface Props {
  kg: number;
  /** Body weight without its fat. Null when that can't be estimated. */
  leanKg: number | null;
}

/** What the last meal turns into, when it peaks, and how meals like it leave this person. */
export function AfterMeal({ kg, leanKg }: Props) {
  const { meals, note } = useMeals();
  const asking = useReminders((state) => state.settings.awake.enabled);
  const change = useReminders((state) => state.change);
  const now = useTick(true, 30_000);
  const [open, setOpen] = useState(false);
  const [moving, setMoving] = useState(false);
  const [failed, setFailed] = useState(false);

  const meal = mealNow(meals, now);
  if (!meal) return null;

  const attempt = (action: Promise<unknown>) => {
    setFailed(false);
    action.catch((error: unknown) => {
      console.error('Could not save how a meal went', error);
      setFailed(true);
    });
  };
  const save = (patch: Partial<Omit<MealNote, 'foodId'>>) => attempt(note(meal, patch));
  const askMe = async () => {
    await change('awake', { enabled: true });
    if ((await getPermission('notifications')) !== 'granted') router.push('/reminders');
  };

  const sugar = formatWhole(meal.sugarG);
  const usual = usualSugar(meals, meal);
  const like = mealsLike(meal.sugarG, meals, meal);
  const time = canAsk(meal, now);

  return (
    <View style={styles.card}>
      <View>
        <Txt variant="heading" accessibilityRole="header">
          Your last meal
        </Txt>
        <Txt color="muted">{mealNames(meal)}</Txt>
        <View style={styles.eaten}>
          <Txt color="muted">{`Eaten at ${formatClock(meal.eatenAt)}`}</Txt>
          <Press
            accessibilityLabel={moving ? 'Done changing the time' : 'Change when you ate it'}
            onPress={() => setMoving(!moving)}
            style={styles.change}>
            <Txt variant="strong">{moving ? 'Done' : 'Change'}</Txt>
          </Press>
        </View>
        {moving && <EatenAt meal={meal} onChange={(eatenAt) => save({ eatenAt })} />}
      </View>

      <View>
        <View style={styles.number}>
          <RollingNumber value={sugar} size={80} label={`About ${sugar} grams of sugar once digested`} />
          <Txt variant="heading" style={styles.unit} importantForAccessibility="no">
            g
          </Txt>
        </View>
        <Txt variant="strong">of sugar, once your body digests it</Txt>
        <View style={styles.facts}>
          {leanKg !== null && (
            <Fact label="Per kg, not counting fat" value={`${(meal.sugarG / leanKg).toFixed(1)} g`} />
          )}
          {usual !== null && <Fact label="Your usual meal" value={`${formatWhole(usual)} g`} />}
        </View>
      </View>

      <PeakLine eatenAt={meal.eatenAt} now={now} />

      {like && (
        <Txt variant="strong">{`Sleepy after ${times(like)} meals about this size.`}</Txt>
      )}
      {meal.feeling === null && now < peakWindow(meal.eatenAt).to && (
        <Txt>A short walk soon after eating keeps the rise smaller.</Txt>
      )}

      <View style={styles.ask}>
        <Txt variant="heading">How awake are you?</Txt>
        {time ? (
          <Segmented
            label="How awake you are"
            options={FEELING_CHOICES}
            value={meal.feeling}
            onChange={(feeling) => save({ feeling })}
          />
        ) : (
          <Txt color="muted">{`Too early to tell. Come back after ${formatClock(meal.eatenAt + ASK_AFTER_MS)}.`}</Txt>
        )}
        {failed && <Txt accessibilityLiveRegion="assertive">That didn’t save. Please try again.</Txt>}
        {meal.feeling === 'sleepy' && (
          <Txt variant="strong" accessibilityLiveRegion="polite">
            Let it pass before you drive.
          </Txt>
        )}
        <Txt color="muted">{patternWords(findPattern(meals))}</Txt>
        {oftenSleepy(meals) && (
          <Txt>You are sleepy after most meals, big or small. That is worth telling a doctor.</Txt>
        )}
        {meal.feeling !== null && !asking && (
          <Button kind="quiet" label="Ask me after lunch" onPress={() => attempt(askMe())} />
        )}
      </View>

      {open && (
        <Animated.View entering={FadeIn.duration(200)} style={styles.how}>
          <Txt>
            {`Carbs turn into sugar as you digest them. Fibre doesn’t, so it is left out. All your blood holds only about ${bloodSugarG(kg)} g of sugar at a time. Insulin rises to move the rest into your muscles, liver and fat.`}
          </Txt>
          <Txt>
            A phone can’t measure blood sugar or insulin, so Taal shows no number for them. The time
            comes from a study of healthy young adults with a sensor. Yours can be different.
          </Txt>
          <Txt>If you take medicine that changes your blood sugar, follow your doctor, not this card.</Txt>
        </Animated.View>
      )}
      <Button kind="quiet" label={open ? 'Close' : 'How this works'} onPress={() => setOpen(!open)} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, backgroundColor: colors.surface, padding: space.l, gap: space.l },
  eaten: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m },
  change: { minHeight: TOUCH, minWidth: TOUCH, alignItems: 'flex-end', justifyContent: 'center' },
  facts: { gap: space.xs, paddingTop: space.s },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: space.m },
  label: { flex: 1 },
  number: { flexDirection: 'row', alignItems: 'flex-end', gap: space.s },
  unit: { paddingBottom: 10 },
  peak: { gap: space.xs },
  line: { height: 22, borderRadius: radius.pill, backgroundColor: colors.raised, marginTop: space.s },
  band: { position: 'absolute', height: '100%', borderRadius: radius.pill, backgroundColor: colors.text },
  now: {
    position: 'absolute',
    top: -5,
    bottom: -5,
    width: 6,
    marginLeft: -3,
    borderRadius: 3,
    backgroundColor: colors.muted,
    borderWidth: 1,
    borderColor: colors.surface,
  },
  ends: { flexDirection: 'row', justifyContent: 'space-between' },
  ask: { gap: space.s + space.xs },
  how: { gap: space.m },
});
