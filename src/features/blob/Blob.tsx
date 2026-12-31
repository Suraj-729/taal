import { Canvas, Fill, Shader, Skia } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  Easing,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { GoalProgress } from '@/logic/goals';
import { colors, spring } from '@/theme';

import { BLOB_SHADER } from './blobShader';

const effect = Skia.RuntimeEffect.Make(BLOB_SHADER);

const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16) / 255;
const rgb = (hex: string) => [channel(hex, 1), channel(hex, 3), channel(hex, 5)];
/** Same order as the layers, from the ground up. */
const LAYERS = ['steps', 'water', 'protein', 'fibre'] as const;
const TINTS = [colors.move, colors.water, colors.protein, colors.fibre].flatMap(rgb);

/** One strong beat, then three lighter ones, like the bars in onboarding. */
const BEATS = [1, 0.45, 0.6, 0.45];
const BLINK_EVERY_S = 4.2;
const BLINK_S = 0.16;
const BURST_MS = 1600;
const SHORT_SCREEN = 720;
const HEADROOM = 0.25;

/** What was on screen last, so coming back to Home carries on instead of starting from zero. */
const shown = { steps: 0, water: 0, protein: 0, fibre: 0 };

interface Props {
  progress: GoalProgress;
  /** Set once a day, when the last goal lands. */
  celebrating: boolean;
  onCelebrate: () => void;
  label: string;
}

const clamp01 = (value: number) => {
  'worklet';
  return Math.min(1, Math.max(0, value));
};
const mix = (from: number, to: number, by: number) => {
  'worklet';
  return from + (to - from) * by;
};

export function Blob({ progress, celebrating, onCelebrate, label }: Props) {
  const { width, height: screenHeight } = useWindowDimensions();
  const height = screenHeight < SHORT_SCREEN ? 200 : 270;
  const still = useReducedMotion();
  // Food is logged on another tab while this one keeps running. The blob holds still until it is
  // back on screen, so it fills up, and bursts, where it can be seen.
  const focused = useIsFocused();

  const steps = useSharedValue(shown.steps);
  const water = useSharedValue(shown.water);
  const protein = useSharedValue(shown.protein);
  const fibre = useSharedValue(shown.fibre);
  const joy = useSharedValue(progress.allDone && !celebrating ? 1 : 0);
  const poke = useSharedValue(0);
  const burst = useSharedValue(0);
  const lookX = useSharedValue(0);
  const lookY = useSharedValue(0);
  const flow = useSharedValue(1); // the body's own time: slow asleep, quick when full
  const beat = useSharedValue(0);
  const seconds = useSharedValue(1);

  useEffect(() => {
    if (!focused) return;
    for (const layer of LAYERS) shown[layer] = progress[layer];
    steps.set(withSpring(progress.steps, spring));
    water.set(withSpring(progress.water, spring));
    protein.set(withSpring(progress.protein, spring));
    fibre.set(withSpring(progress.fibre, spring));
  }, [focused, progress, steps, water, protein, fibre]);

  useEffect(() => {
    if (!focused) return;
    if (!celebrating) {
      joy.set(withTiming(progress.allDone ? 1 : 0, { duration: 250 }));
      return;
    }
    onCelebrate();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    joy.set(withTiming(1, { duration: 250 }));
    if (!still) {
      burst.set(0);
      burst.set(withDelay(350, withTiming(1, { duration: BURST_MS, easing: Easing.linear })));
    }
  }, [focused, celebrating, onCelebrate, progress.allDone, still, joy, burst]);

  const energy = useDerivedValue(() =>
    clamp01((steps.get() + water.get() + protein.get() + fibre.get()) / LAYERS.length),
  );

  const frames = useFrameCallback((frame) => {
    const passed = Math.min(frame.timeSincePreviousFrame ?? 16, 50) / 1000;
    const awake = energy.get();
    seconds.set(seconds.get() + passed);
    flow.set(flow.get() + passed * mix(0.35, 1.4, awake));
    beat.set(beat.get() + passed * mix(0.3, 1.15, awake));
  }, false);

  // The only thing in the app that loops, so it stops whenever Home is not on screen.
  useFocusEffect(
    useCallback(() => {
      frames.setActive(!still);
      return () => frames.setActive(false);
    }, [frames, still]),
  );

  const uniforms = useDerivedValue(() => {
    const awake = energy.get();
    const hit = BEATS[Math.floor(beat.get()) % BEATS.length] ?? 0;
    const inBlink = (seconds.get() % BLINK_EVERY_S) / BLINK_S;
    const lids = inBlink < 1 ? Math.abs(inBlink * 2 - 1) : 1;
    return {
      size: [width, height],
      time: flow.get(),
      energy: awake,
      pulse: hit * Math.exp(-(beat.get() % 1) * 4.5),
      poke: poke.get(),
      burst: burst.get(),
      eyes: clamp01(awake * 3) * lids,
      joy: joy.get(),
      look: [lookX.get(), lookY.get()],
      fill: [steps.get(), water.get(), protein.get(), fibre.get()].map(clamp01),
      tint: TINTS,
    };
  });

  const touch = (x: number, y: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (still) return;
    const glance = (to: number) => withSequence(withSpring(to, spring), withDelay(900, withSpring(0, spring)));
    lookX.set(glance((x / width) * 2 - 1));
    lookY.set(glance(1 - (y / height) * 2));
    poke.set(
      withSequence(
        withTiming(1, { duration: 90 }),
        withSpring(0, { mass: 1, damping: 7, stiffness: 190 }),
      ),
    );
  };

  if (!effect) return null; // the shader is fixed at build time, so this only guards the type

  return (
    <View pointerEvents="box-none">
      <Canvas style={{ width, height }} pointerEvents="none">
        <Fill>
          <Shader source={effect} uniforms={uniforms} />
        </Fill>
      </Canvas>
      {/* The top of the canvas is headroom that overlaps the header, so it takes no touches. */}
      <Pressable
        accessibilityRole="image"
        accessibilityLabel={label}
        style={[styles.touch, { top: height * HEADROOM }]}
        onPressIn={(event) =>
          touch(event.nativeEvent.locationX, event.nativeEvent.locationY + height * HEADROOM)
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  touch: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
