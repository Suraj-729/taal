import { localDay } from './dates';
import { addUp, type Nutrients } from './food';
import { countsForStreak, GLASS_ML, type DayGoals } from './goals';
import { makePlan, type PlanInput } from './plan';

/** The numbers that start again every day. */
interface DayNumbers {
  /** Null when steps can't be counted, so the widget never shows a made-up zero. */
  steps: number | null;
  glasses: number;
  eaten: number;
  kcalTarget: number;
  burned: number;
  protein: number;
  fibre: number;
  fibreGoal: number;
}

/**
 * What the home screen widget is given. It is read by WidgetDay.kt, so change both together.
 *
 * The widget can't run any of this code while the app is closed. So it also gets the numbers for a
 * day that has just begun, and what one more step adds, worked out here by the same formulas.
 */
export interface WidgetData {
  day: string;
  today: DayNumbers;
  newDay: DayNumbers;
  stepGoal: number;
  glassGoal: number;
  proteinGoal: number;
  burnedPerStep: number;
  targetPerStep: number;
  fibreGoalPerStep: number;
  streak: number;
  /** Today already counts, so the streak survives midnight. */
  dayCounted: boolean;
  /** Steps come from Health Connect, which the widget may be allowed to read by itself. */
  healthConnect: boolean;
}

export interface WidgetInput extends Omit<PlanInput, 'settings'> {
  settings: PlanInput['settings'] & DayGoals;
  /** False when steps aren't allowed or this phone can't count them. */
  stepsKnown: boolean;
  healthConnect: boolean;
  waterMl: number;
  food: readonly Nutrients[];
  streak: number;
}

/** Enough steps that rounding inside the target doesn't matter. */
const SAMPLE_STEPS = 10_000;

export function widgetData(input: WidgetInput): WidgetData {
  const { settings, steps, waterMl, now } = input;
  const plan = makePlan(input);
  const further = makePlan({ ...input, steps: steps + SAMPLE_STEPS });
  const fresh = makePlan({ ...input, steps: 0, runs: [] });
  const eaten = addUp(input.food);
  const perStep = (more: number, less: number) => (more - less) / SAMPLE_STEPS;
  const targetPerStep = perStep(further.targets.kcal, plan.targets.kcal);

  return {
    day: localDay(now),
    today: {
      steps: input.stepsKnown ? steps : null,
      glasses: Math.round(waterMl / GLASS_ML),
      eaten: Math.round(eaten.kcal),
      kcalTarget: plan.targets.kcal,
      burned: Math.round(plan.walkKcal + plan.runKcal),
      protein: Math.round(eaten.protein),
      fibre: Math.round(eaten.fibre),
      fibreGoal: plan.targets.fibreG,
    },
    newDay: {
      steps: input.stepsKnown ? 0 : null,
      glasses: 0,
      eaten: 0,
      kcalTarget: fresh.targets.kcal,
      burned: 0,
      protein: 0,
      fibre: 0,
      fibreGoal: fresh.targets.fibreG,
    },
    stepGoal: settings.stepGoal,
    glassGoal: Math.round(settings.waterGoalMl / GLASS_ML),
    proteinGoal: plan.targets.proteinG,
    burnedPerStep: perStep(further.walkKcal, plan.walkKcal),
    targetPerStep,
    fibreGoalPerStep: (targetPerStep * plan.targets.fibrePer1000) / 1000,
    streak: input.streak,
    dayCounted: countsForStreak({ steps, waterMl }, settings),
    healthConnect: input.healthConnect,
  };
}
