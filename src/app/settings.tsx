import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HoldButton } from '@/components/HoldButton';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { Txt } from '@/components/Txt';
import type { Settings as SettingsData } from '@/db/types';
import type { Field } from '@/features/questions/draft';
import { PermissionRows } from '@/features/settings/PermissionRows';
import { ControlRow, Group, LinkRow, StepperRow } from '@/features/settings/Row';
import { GLASS_ML, STEP_GOAL, WATER_GOAL_ML } from '@/logic/goals';
import { LOSS_PACES } from '@/logic/safety';
import { FIBRE_LIMITS, PROTEIN_LIMITS } from '@/logic/targets';
import type { ActivityLevel, Goal } from '@/logic/types';
import { formatHeight, formatWeight, formatWhole } from '@/logic/units';
import { useApp } from '@/store/app';
import { useDay } from '@/store/day';
import { usePlan } from '@/store/usePlan';
import { space } from '@/theme';

const GOALS: Record<Goal, string> = {
  lose: 'Lose weight',
  maintain: 'Stay steady',
  gain: 'Gain weight',
};
const ACTIVITY: Record<ActivityLevel, string> = {
  light: 'Everyday stuff',
  runner: 'I run most weeks',
  strength: 'I lift',
};

const edit = (field: Field) => () =>
  router.push({ pathname: '/edit/[field]', params: { field } });

export default function Settings() {
  const insets = useSafeAreaInsets();
  const { profile, settings, updateSettings, deleteEverything } = useApp();
  const resetDay = useDay((state) => state.reset);
  const plan = usePlan();
  const [problem, setProblem] = useState<string | null>(null);
  if (!profile || !plan) return null; // the root layout only opens this once both exist

  const change = (patch: Partial<SettingsData>) => {
    setProblem(null);
    updateSettings(patch).catch((error: unknown) => {
      console.error('Could not save settings', error);
      setProblem('That change didn’t save. Please try again.');
    });
  };

  const erase = () => {
    setProblem(null);
    deleteEverything().then(resetDay).catch((error: unknown) => {
      console.error('Could not delete data', error);
      setProblem('Your data was not fully deleted. Please try again.');
    });
  };

  const { targets } = plan;

  return (
    <Screen title="Settings" corner={{ label: 'Done', onPress: () => router.back() }}>
      {problem && <Txt accessibilityLiveRegion="assertive">{problem}</Txt>}

      <Group title="You">
        <LinkRow label="Name" value={profile.name} onPress={edit('name')} />
        <LinkRow label="Age" value={String(plan.age)} onPress={edit('age')} />
        <LinkRow
          label="Formula"
          value={profile.sex === 'male' ? 'Male' : 'Female'}
          onPress={edit('sex')}
        />
        <LinkRow
          label="Height"
          value={formatHeight(profile.heightCm, settings.heightUnit)}
          onPress={edit('height')}
        />
        <LinkRow
          label="Weight"
          value={formatWeight(plan.kg, settings.weightUnit)}
          onPress={edit('weight')}
        />
        <LinkRow
          label="Food"
          value={profile.diet === 'veg' ? 'Veg' : 'Non-veg'}
          onPress={edit('diet')}
        />
      </Group>

      <Group title="Goals">
        <LinkRow label="Goal" value={GOALS[profile.goal]} onPress={edit('goal')} />
        {targets.goal === 'lose' && (
          <ControlRow label="Pace each week">
            <Segmented
              label="Weight-loss pace"
              options={LOSS_PACES.map((pace) => ({
                value: pace,
                label: settings.weightUnit === 'kg' ? `${pace} kg` : pace === 0.5 ? '1.1 lb' : '0.55 lb',
              }))}
              value={settings.lossPace}
              onChange={(lossPace) => change({ lossPace })}
            />
          </ControlRow>
        )}
        <LinkRow label="Movement" value={ACTIVITY[profile.activity]} onPress={edit('activity')} />
        <StepperRow
          label="Protein"
          value={targets.proteinPerKg}
          text={`${targets.proteinG} g`}
          rule={`${targets.proteinPerKg} g per kg`}
          {...PROTEIN_LIMITS}
          onChange={(proteinPerKg) => change({ proteinPerKg })}
          onReset={settings.proteinPerKg === null ? undefined : () => change({ proteinPerKg: null })}
        />
        <StepperRow
          label="Fibre"
          value={targets.fibrePer1000}
          text={`${targets.fibreG} g`}
          rule={`${targets.fibrePer1000} g per 1,000 kcal`}
          {...FIBRE_LIMITS}
          onChange={(fibrePer1000) => change({ fibrePer1000 })}
          onReset={settings.fibrePer1000 === null ? undefined : () => change({ fibrePer1000: null })}
        />
      </Group>

      <Group title="Every day">
        <StepperRow
          label="Steps"
          value={settings.stepGoal}
          text={formatWhole(settings.stepGoal)}
          rule="One goal a day keeps your streak"
          min={STEP_GOAL.min}
          max={STEP_GOAL.max}
          step={STEP_GOAL.step}
          onChange={(stepGoal) => change({ stepGoal })}
        />
        <StepperRow
          label="Water"
          value={settings.waterGoalMl}
          text={`${settings.waterGoalMl / GLASS_ML} glasses`}
          rule={`${GLASS_ML} ml each. If a doctor limits your fluids, follow that`}
          min={WATER_GOAL_ML.min}
          max={WATER_GOAL_ML.max}
          step={WATER_GOAL_ML.step}
          onChange={(waterGoalMl) => change({ waterGoalMl })}
        />
      </Group>

      <Group title="Permissions">
        <PermissionRows />
      </Group>

      <View style={styles.block}>
        <Txt variant="heading" accessibilityRole="header">
          Your data
        </Txt>
        <Txt color="muted">
          Everything is stored on this phone only. It isn’t backed up, so deleting the app or
          losing the phone loses it too.
        </Txt>
        <HoldButton
          label="Hold to delete all data"
          confirmTitle="Delete all data?"
          confirmBody="Your profile, settings, weight, steps and water will be erased. This can’t be undone."
          confirmAction="Delete everything"
          onComplete={erase}
        />
      </View>

      <View style={[styles.block, { paddingBottom: insets.bottom }]}>
        <Txt variant="heading" accessibilityRole="header">
          Where the numbers come from
        </Txt>
        <Txt color="muted">
          Resting burn uses the Mifflin-St Jeor formula. Your day is resting burn × 1.2, plus
          activity the app has tracked. The calorie target never goes below resting burn.
        </Txt>
        <Txt color="muted">
          Walking burns about 0.5 kcal for each kg and km. Distance comes from your steps and
          height, so treat it as a rough guide.
        </Txt>
        <Txt color="muted">
          These are estimates, not medical advice. Talk to a doctor or dietitian before big changes.
        </Txt>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ block: { gap: space.m } });
