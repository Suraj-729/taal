import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { isAnswered, isField, type Draft, type Field } from '@/features/questions/draft';
import { Question } from '@/features/questions/Question';
import { currentAge } from '@/logic/dates';
import { useApp } from '@/store/app';
import { colors, GUTTER, space, TOUCH } from '@/theme';

/** Changes one answer, using the same screen that asked for it in onboarding. */
export default function Edit() {
  const { field } = useLocalSearchParams<{ field: string }>();
  return isField(field) ? <EditField field={field} /> : <Redirect href="/" />;
}

function useSavedDraft(): Draft | null {
  const profile = useApp((state) => state.profile);
  const settings = useApp((state) => state.settings);
  const kg = useApp((state) => state.weights[0]?.kg);
  const [draft] = useState<Draft | null>(() =>
    profile && kg !== undefined
      ? {
          name: profile.name,
          age: currentAge(profile.ageWhenSet, profile.ageSetOn, new Date()),
          sex: profile.sex,
          heightCm: profile.heightCm,
          kg,
          activity: profile.activity,
          goal: profile.goal,
          diet: profile.diet,
          heightUnit: settings.heightUnit,
          weightUnit: settings.weightUnit,
        }
      : null,
  );
  return draft;
}

function EditField({ field }: { field: Field }) {
  const insets = useSafeAreaInsets();
  const saved = useSavedDraft();
  const { updateProfile, updateSettings, logWeight } = useApp();
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!draft) return <Redirect href="/" />;

  const persist = async () => {
    switch (field) {
      case 'name':
        return updateProfile({ name: draft.name.trim() });
      case 'age':
        return updateProfile({ age: draft.age });
      case 'sex':
        return updateProfile(draft.sex ? { sex: draft.sex } : {});
      case 'activity':
        // A new activity level brings its own protein default back.
        await updateProfile(draft.activity ? { activity: draft.activity } : {});
        return updateSettings({ proteinPerKg: null });
      case 'goal':
        return updateProfile(draft.goal ? { goal: draft.goal } : {});
      case 'diet':
        return updateProfile(draft.diet ? { diet: draft.diet } : {});
      case 'height':
        await updateProfile({ heightCm: draft.heightCm });
        return updateSettings({ heightUnit: draft.heightUnit });
      case 'weight':
        await logWeight(draft.kg);
        return updateSettings({ weightUnit: draft.weightUnit });
    }
  };

  const save = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await persist();
      router.back();
    } catch (error) {
      console.error(`Could not save ${field}`, error);
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <View style={[styles.top, { paddingTop: insets.top + space.s }]}>
        <Press accessibilityLabel="Cancel" onPress={() => router.back()} style={styles.cancel}>
          <Txt variant="strong">Cancel</Txt>
        </Press>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Question
          field={field}
          draft={draft}
          onChange={(change) => setDraft((current) => current && { ...current, ...change })}
        />
      </ScrollView>
      <View style={[styles.actions, { paddingBottom: insets.bottom + space.m }]}>
        {failed && (
          <Txt accessibilityLiveRegion="assertive">
            That didn’t save. Check that your phone has free space, then try again.
          </Txt>
        )}
        <Button
          label="Save"
          busy={busy}
          disabled={!isAnswered(field, draft)}
          onPress={() => void save()}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.base },
  top: { paddingHorizontal: GUTTER },
  cancel: { minHeight: TOUCH, minWidth: TOUCH, alignSelf: 'flex-start', justifyContent: 'center' },
  content: { flexGrow: 1, paddingHorizontal: GUTTER, paddingVertical: space.l },
  actions: { paddingHorizontal: GUTTER, paddingTop: space.s, gap: space.s },
});
