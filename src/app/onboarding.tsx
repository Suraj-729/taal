import { useEffect, useState } from 'react';
import {
  AppState,
  BackHandler,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, { FadeInLeft, FadeInRight, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BeatMark } from '@/components/BeatMark';
import { BeatProgress } from '@/components/BeatProgress';
import { Button } from '@/components/Button';
import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { BackupError } from '@/db/backup';
import { PERMISSION_ORDER } from '@/features/onboarding/permissionCopy';
import { PermissionStep } from '@/features/onboarding/PermissionStep';
import { EMPTY_DRAFT, FIELDS, isAnswered, toNewProfile, type Draft } from '@/features/questions/draft';
import { Question } from '@/features/questions/Question';
import { EstimateNote, TargetSlabs } from '@/features/today/TargetSlabs';
import { calculateTargets } from '@/logic/targets';
import {
  getPermission,
  openPermissionSettings,
  requestPermission,
  type PermissionId,
  type PermissionState,
} from '@/services/permissions';
import { pickCopy } from '@/services/files';
import { useApp } from '@/store/app';
import { bringBack, COPY_PROBLEMS } from '@/store/copy';
import { colors, GUTTER, space, TOUCH } from '@/theme';

type Step =
  | { kind: 'welcome' }
  | { kind: 'question'; field: (typeof FIELDS)[number] }
  | { kind: 'permission'; id: PermissionId }
  | { kind: 'plan' };

const STEPS: readonly Step[] = [
  { kind: 'welcome' },
  ...FIELDS.map((field) => ({ kind: 'question' as const, field })),
  ...PERMISSION_ORDER.map((id) => ({ kind: 'permission' as const, id })),
  { kind: 'plan' },
];

type PermissionMap = Record<PermissionId, { state: PermissionState; asked: boolean }>;

const UNASKED: PermissionMap = {
  location: { state: 'askable', asked: false },
  steps: { state: 'askable', asked: false },
  notifications: { state: 'askable', asked: false },
};

export default function Onboarding() {
  const insets = useSafeAreaInsets();
  const finish = useApp((state) => state.finishOnboarding);

  const [index, setIndex] = useState(0);
  const [forward, setForward] = useState(true);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [permissions, setPermissions] = useState(UNASKED);
  const [asking, setAsking] = useState<PermissionId | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [bringing, setBringing] = useState(false);
  const [copyNote, setCopyNote] = useState<string | null>(null);

  const step = STEPS[index] ?? { kind: 'welcome' };
  const newProfile = toNewProfile(draft);

  const patch = (change: Partial<Draft>) => setDraft((current) => ({ ...current, ...change }));
  const next = () => {
    setAsking(null);
    setForward(true);
    setIndex((i) => Math.min(i + 1, STEPS.length - 1));
  };
  const back = () => {
    setAsking(null);
    setForward(false);
    setIndex((i) => Math.max(i - 1, 0));
  };

  useEffect(() => {
    if (index === 0) return; // let Android leave the app from the first screen
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setAsking(null);
      setForward(false);
      setIndex((i) => Math.max(i - 1, 0));
      return true;
    });
    return () => subscription.remove();
  }, [index]);

  const permissionId = step.kind === 'permission' ? step.id : null;
  useEffect(() => {
    if (!permissionId) return;
    let current = true;
    const read = async (only?: PermissionState) => {
      const state = await getPermission(permissionId);
      if (!current || (only && state !== only)) return;
      setPermissions((all) => ({ ...all, [permissionId]: { ...all[permissionId], state } }));
    };
    void read();
    // Coming back from the phone's own screens: notice a yes, even if the prompt never reported it.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void read('granted');
    });
    return () => {
      current = false;
      subscription.remove();
    };
  }, [permissionId]);

  const ask = async (id: PermissionId) => {
    setAsking(id);
    const state = await requestPermission(id);
    setPermissions((all) => ({ ...all, [id]: { state, asked: true } }));
    setAsking((current) => (current === id ? null : current));
    if (state !== 'granted') return;
    // The answer can arrive after they have moved on. Only leave the step that asked.
    setForward(true);
    setIndex((i) => {
      const at = STEPS[i];
      return at?.kind === 'permission' && at.id === id ? i + 1 : i;
    });
  };

  const save = async () => {
    if (!newProfile) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      // Saving flips the guard in the root layout, which opens the app.
      await finish(newProfile, draft.kg, {
        heightUnit: draft.heightUnit,
        weightUnit: draft.weightUnit,
      });
    } catch (error) {
      console.error('Could not save onboarding', error);
      setSaveFailed(true);
      setSaving(false);
    }
  };

  const restore = async () => {
    setCopyNote(null);
    setBringing(true);
    try {
      const copy = await pickCopy();
      if (copy) await bringBack(copy); // opens the app, like finishing the questions does
    } catch (error) {
      console.error('Could not bring back a copy', error);
      setCopyNote(
        error instanceof BackupError
          ? COPY_PROBLEMS[error.problem]
          : 'That copy couldn’t be used. You can try again or start fresh.',
      );
    } finally {
      setBringing(false);
    }
  };

  const renderStep = () => {
    switch (step.kind) {
      case 'welcome':
        return (
          <View style={styles.welcome}>
            <BeatMark />
            <Txt variant="hero" accessibilityRole="header">
              Taal
            </Txt>
            <Txt variant="heading">Taal means rhythm. Let’s find yours.</Txt>
            <Txt color="muted">
              Eight quick questions. No account, and everything you enter stays on this phone.
            </Txt>
            {copyNote && <Txt accessibilityLiveRegion="assertive">{copyNote}</Txt>}
          </View>
        );
      case 'question':
        return (
          <Question
            field={step.field}
            draft={draft}
            onChange={patch}
            onSubmit={() => {
              if (isAnswered(step.field, draft)) next();
            }}
          />
        );
      case 'permission':
        return <PermissionStep id={step.id} {...permissions[step.id]} />;
      case 'plan':
        return newProfile ? (
          <View style={styles.plan}>
            <Txt variant="title" accessibilityRole="header">
              {`Here’s your beat, ${newProfile.name}`}
            </Txt>
            <TargetSlabs
              kg={draft.kg}
              weightUnit={draft.weightUnit}
              targets={calculateTargets({
                ...newProfile,
                kg: draft.kg,
                lossKgPerWeek: 0.5,
                proteinPerKg: null,
                fibrePer1000: null,
                trackedActivityKcal: 0,
              })}
            />
            <EstimateNote />
            {saveFailed && (
              <Txt accessibilityLiveRegion="assertive">
                That didn’t save. Check that your phone has free space, then try again.
              </Txt>
            )}
          </View>
        ) : null;
    }
  };

  const renderActions = () => {
    switch (step.kind) {
      case 'welcome':
        return (
          <>
            <Button label="Start" onPress={next} />
            <Button kind="quiet" label="I have a copy from before" busy={bringing} onPress={() => void restore()} />
          </>
        );
      case 'question':
        return (
          <Button label="Continue" onPress={next} disabled={!isAnswered(step.field, draft)} />
        );
      case 'permission': {
        const { state, asked } = permissions[step.id];
        if (state === 'granted' || state === 'unavailable') {
          return <Button label="Continue" onPress={next} />;
        }
        if (state === 'blocked') {
          return (
            <>
              <Button label="Continue" onPress={next} />
              <Button
                kind="quiet"
                label="Open settings"
                onPress={() => void openPermissionSettings(step.id)}
              />
            </>
          );
        }
        return (
          <>
            <Button
              label={asked ? 'Ask me again' : 'Allow'}
              busy={asking === step.id}
              onPress={() => void ask(step.id)}
            />
            {/* Never disabled: a lost answer must not trap anyone here. */}
            <Button kind="quiet" label="Not now" onPress={next} />
          </>
        );
      }
      case 'plan':
        return <Button label="Let’s go" busy={saving} onPress={() => void save()} />;
    }
  };

  const entering = forward ? FadeInRight.duration(220) : FadeInLeft.duration(220);

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <View style={[styles.top, { paddingTop: insets.top + space.s }]}>
        {index > 0 && (
          <>
            <Press accessibilityLabel="Back" onPress={back} style={styles.back}>
              <Txt variant="strong">Back</Txt>
            </Press>
            <BeatProgress step={index} total={STEPS.length - 1} />
          </>
        )}
      </View>
      <ScrollView
        key={index}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <Animated.View entering={entering} exiting={FadeOut.duration(150)} style={styles.grow}>
          {renderStep()}
        </Animated.View>
      </ScrollView>
      <View style={[styles.actions, { paddingBottom: insets.bottom + space.m }]}>
        {renderActions()}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.base },
  top: {
    minHeight: TOUCH + space.s,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    paddingHorizontal: GUTTER,
  },
  back: { minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center' },
  scroll: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: GUTTER, paddingVertical: space.l },
  grow: { flexGrow: 1 },
  welcome: { flexGrow: 1, gap: space.m },
  plan: { gap: space.l },
  actions: { paddingHorizontal: GUTTER, paddingTop: space.s, gap: space.xs },
});
