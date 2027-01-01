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
import { CopyGroup } from '@/features/settings/CopyGroup';
import { PermissionRows } from '@/features/settings/PermissionRows';
import { ControlRow, Group, LinkRow, StepperRow } from '@/features/settings/Row';
import { WidgetGroup } from '@/features/settings/WidgetRows';
import { GLASS_ML, STEP_GOAL, WATER_GOAL_ML } from '@/logic/goals';
import { REMINDERS } from '@/logic/reminders';
import { LOSS_PACES } from '@/logic/safety';
import { FIBRE_LIMITS, PROTEIN_LIMITS } from '@/logic/targets';
import type { ActivityLevel, Goal } from '@/logic/types';
import { formatHeight, formatWeight, formatWhole } from '@/logic/units';
import { clearLeftovers } from '@/services/files';
import { clearPhotos } from '@/services/foodPhoto';
import { clearMapCache } from '@/services/mapCache';
import { useApp } from '@/store/app';
import { useCycle } from '@/store/cycle';
import { useDay } from '@/store/day';
import { useFood } from '@/store/food';
import { usePhotoAi, usePhotoAiStatus } from '@/store/photoAi';
import { useReminders } from '@/store/reminders';
import { useRun } from '@/store/run';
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

const STREETS = [
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
] as const;

const edit = (field: Field) => () =>
  router.push({ pathname: '/edit/[field]', params: { field } });

export default function Settings() {
  const insets = useSafeAreaInsets();
  const { profile, settings, updateSettings, deleteEverything } = useApp();
  const resetDay = useDay((state) => state.reset);
  const resetFood = useFood((state) => state.reset);
  const reminders = useReminders((state) => state.settings);
  const photoAi = usePhotoAiStatus();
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
    (async () => {
      await useRun.getState().abandon(); // a run in progress would keep writing
      await deleteEverything();
      // Leftovers outside the database. If one fails, the data itself is still gone.
      clearLeftovers();
      clearPhotos();
      await usePhotoAi.getState().remove();
      await useCycle.getState().erase();
      await clearMapCache();
      resetDay();
      resetFood();
    })().catch((error: unknown) => {
      console.error('Could not delete data', error);
      setProblem('Your data was not fully deleted. Please try again.');
    });
  };

  const { targets } = plan;
  const remindersOn = REMINDERS.filter((kind) => reminders[kind].enabled).length;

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
          rule="Reach steps or water to keep your streak"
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

      <Group title="Reminders">
        <LinkRow
          label="What and when"
          value={remindersOn === 0 ? 'All off' : `${remindersOn} on`}
          onPress={() => router.push('/reminders')}
        />
      </Group>

      <Group title="Private">
        <LinkRow
          label="Cycle diary"
          value={settings.cycleDiary ? (settings.cycleLock ? 'On, locked' : 'On') : 'Off'}
          onPress={() => router.push('/cycle')}
        />
        <LinkRow label="Page for your doctor" value="Make one" onPress={() => router.push('/doctor')} />
      </Group>

      <Group title="Food from a photo">
        <LinkRow
          label="Photo AI"
          value={photoAi === 'on' ? 'On' : 'Off'}
          onPress={() => router.push('/photo-key')}
        />
      </Group>

      <Group title="Running">
        <ControlRow label="Street map">
          <Segmented
            label="Street map"
            options={STREETS}
            value={settings.streetMap ? 'on' : 'off'}
            onChange={(value) => change({ streetMap: value === 'on' })}
          />
          <Txt variant="small" color="muted">
            Streets load from OpenFreeMap, which can see which area you look at, but never your
            route. When off, routes draw on a plain background and nothing is loaded.
          </Txt>
        </ControlRow>
      </Group>

      <WidgetGroup />

      <Group title="Permissions">
        <PermissionRows />
      </Group>

      <CopyGroup />

      <View style={styles.block}>
        <Txt variant="heading" accessibilityRole="header">
          Your data
        </Txt>
        <Txt color="muted">
          Everything is stored on this phone only. Nothing you log is sent anywhere, except a food
          photo if you turned that on. It isn’t backed up by itself, so deleting the app
          or losing the phone loses it, unless you saved a copy somewhere else.
        </Txt>
        <HoldButton
          label="Hold to delete all data"
          confirmTitle="Delete all data?"
          confirmBody="Your profile, settings, weight, steps, water, food, runs, routes, badges and cycle diary will be erased, and your OpenRouter key with them. Copies you saved stay where you put them. This can’t be undone."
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
          Running burns about 1 kcal for each kg and km. Slower parts of a recorded run use the
          walking rule. Steps taken during a run aren’t counted again as walking.
        </Txt>
        <Txt color="muted">
          Most food numbers are from USDA FoodData Central (U.S. Department of Agriculture,
          Agricultural Research Service). Paneer is from the UK’s CoFID 2021, which contains public
          sector information licensed under the Open Government Licence v3.0. A few home dishes are
          worked out from a simple recipe. Food from a photo uses these numbers too, and an AI’s guess
          when a dish isn’t in the list. Every food shows its own source.
        </Txt>
        <Txt color="muted">
          A katori here holds 150 ml and a glass 250 ml. Homes differ, so weigh once with Grams if
          you want to be closer.
        </Txt>
        <Txt color="muted">
          These are estimates, not medical advice. Talk to a doctor or dietitian before big changes.
        </Txt>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ block: { gap: space.m } });
