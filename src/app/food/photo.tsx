import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { FOODS } from '@/data/foods';
import { GuessCard } from '@/features/food/GuessCard';
import { PhotoFacts, PhotoKeyForm } from '@/features/food/PhotoKeyForm';
import { PHOTO_PROBLEMS } from '@/features/food/words';
import { addUp, portionNutrients } from '@/logic/food';
import {
  PhotoError,
  photoQuestion,
  readAnswer,
  type Guess,
  type PhotoProblem,
} from '@/logic/photoFood';
import { formatWhole } from '@/logic/units';
import {
  askAboutPhoto,
  canTakePhoto,
  clearPhotos,
  getPhoto,
  shrinkPhoto,
  type FoodPhoto,
} from '@/services/foodPhoto';
import { readPhotoKey } from '@/services/photoKey';
import { useFood, useFoodLoaded } from '@/store/food';
import { usePhotoAi, usePhotoAiStatus } from '@/store/photoAi';
import { colors, radius, space } from '@/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/food'));

type Step =
  | { at: 'start'; note?: string; settings?: boolean }
  | { at: 'asking'; photo: FoodPhoto | null }
  | { at: 'problem'; photo: FoodPhoto | null; problem: PhotoProblem }
  | { at: 'check'; photo: FoodPhoto; guesses: readonly Guess[]; unsure: readonly string[] };

export default function FoodFromPhoto() {
  const status = usePhotoAiStatus();
  if (status === 'loading') return <View style={styles.screen} />;
  return status === 'on' ? <PhotoSteps /> : <TurnOn />;
}

function TurnOn() {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <Screen title="Food from a photo" corner={{ label: 'Cancel', onPress: close }}>
        <PhotoFacts />
        <PhotoKeyForm />
        <View style={{ paddingBottom: insets.bottom }}>
          <Button kind="quiet" label="Add by hand instead" onPress={() => router.replace('/food/add')} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

function PhotoSteps() {
  const insets = useSafeAreaInsets();
  const mine = useFood((state) => state.mine);
  const addAll = useFood((state) => state.addAll);
  useFoodLoaded();
  const [step, setStep] = useState<Step>({ at: 'start' });
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);

  // Leaving stops the request, and no copy of the photo stays behind.
  useEffect(
    () => () => {
      request.current?.abort();
      clearPhotos();
    },
    [],
  );

  const ask = useCallback(
    async (source: string | FoodPhoto) => {
      request.current?.abort();
      const control = new AbortController();
      request.current = control;
      let photo = typeof source === 'string' ? null : source;
      const go = (next: Step) => {
        if (!control.signal.aborted) setStep(next);
      };
      go({ at: 'asking', photo });
      try {
        photo ??= await shrinkPhoto(source as string);
        go({ at: 'asking', photo });
        const key = await readPhotoKey();
        if (!key) throw new PhotoError('key');
        if (control.signal.aborted) return;
        const words = await askAboutPhoto(photo, photoQuestion(FOODS), key, control.signal);
        const answer = readAnswer(words, FOODS, mine);
        if (!answer) throw new PhotoError('unclear');
        go({ at: 'check', photo, ...answer });
      } catch (error) {
        if (!(error instanceof PhotoError)) console.error('Could not read the food photo', error);
        go({ at: 'problem', photo, problem: error instanceof PhotoError ? error.problem : 'busy' });
      }
    },
    [mine],
  );

  // A photo from before Android closed Taal. It goes on as if nothing happened.
  const waiting = usePhotoAi((state) => state.waiting);
  useEffect(() => {
    if (waiting === null) return;
    usePhotoAi.setState({ waiting: null });
    void ask(waiting);
  }, [ask, waiting]);

  const get = async (from: 'camera' | 'gallery') => {
    try {
      const found = await getPhoto(from);
      if (found === null) return;
      if (found === 'refused' || found === 'blocked') {
        setStep({
          at: 'start',
          settings: found === 'blocked',
          note: 'Taal isn’t allowed to use the camera. You can still pick a photo from your gallery.',
        });
        return;
      }
      await ask(found);
    } catch (error) {
      console.error('Could not open the camera or gallery', error);
      setStep({ at: 'problem', photo: null, problem: 'photo' });
    }
  };

  const save = (guesses: readonly Guess[]) => {
    setFailed(false);
    setSaving(true);
    addAll(guesses)
      .then(close)
      .catch((error: unknown) => {
        console.error('Could not save food from a photo', error);
        setFailed(true);
        setSaving(false);
      });
  };

  const pick = (primary: boolean) => (
    <>
      {canTakePhoto && (
        <Button
          kind={primary ? 'primary' : 'quiet'}
          label={primary ? 'Take a photo' : 'Take another photo'}
          onPress={() => void get('camera')}
        />
      )}
      <Button
        kind={primary && !canTakePhoto ? 'primary' : 'quiet'}
        label="Pick from gallery"
        onPress={() => void get('gallery')}
      />
    </>
  );
  const byHand = <Button kind="quiet" label="Add by hand" onPress={() => router.replace('/food/add')} />;

  const footer = () => {
    switch (step.at) {
      case 'start':
        return pick(true);
      case 'asking':
        return (
          <Button
            kind="quiet"
            label="Stop"
            onPress={() => {
              request.current?.abort();
              setStep({ at: 'start' });
            }}
          />
        );
      case 'problem': {
        const { photo } = step;
        return photo ? (
          <>
            <Button label="Try again" onPress={() => void ask(photo)} />
            {byHand}
          </>
        ) : (
          <>
            {pick(true)}
            {byHand}
          </>
        );
      }
      case 'check': {
        const { guesses } = step;
        if (guesses.length === 0) return pick(true);
        const total = addUp(guesses.map(({ food, portion }) => portionNutrients(food.per100, portion)));
        return (
          <>
            {failed && <Txt accessibilityLiveRegion="assertive">That didn’t save. Please try again.</Txt>}
            <Txt variant="strong" accessibilityLiveRegion="polite" style={styles.total}>
              {`About ${formatWhole(total.kcal)} kcal, ${formatWhole(total.protein)} g protein`}
            </Txt>
            <Button
              label={guesses.length === 1 ? 'Add it' : `Add all ${guesses.length}`}
              busy={saving}
              onPress={() => save(guesses)}
            />
          </>
        );
      }
    }
  };

  const photo = step.at === 'start' ? null : step.photo;
  return (
    <View style={styles.screen}>
      <Screen
        title={step.at === 'check' && step.guesses.length > 0 ? 'Is this right?' : 'Food from a photo'}
        corner={{ label: 'Cancel', onPress: close }}
        footer={<View style={[styles.footer, { paddingBottom: insets.bottom + space.s }]}>{footer()}</View>}>
        {photo && (
          <Image
            source={{ uri: photo.uri }}
            accessibilityLabel="Your photo"
            style={[styles.photo, step.at === 'check' ? styles.small : { aspectRatio: shape(photo) }]}
          />
        )}

        {step.at === 'start' && (
          <>
            {step.note && <Txt accessibilityLiveRegion="assertive">{step.note}</Txt>}
            {step.settings && (
              <Button kind="quiet" label="Open phone settings" onPress={() => void Linking.openSettings()} />
            )}
            <Txt>
              Hold the phone above the plate so every food shows. A spoon or a hand next to it helps
              with the size.
            </Txt>
            <Txt color="muted">
              The photo goes to the AI you set up. Keep faces, papers and screens out of it.
            </Txt>
            <View>
              {byHand}
              <Button kind="quiet" label="Key and model" onPress={() => router.push('/photo-key')} />
            </View>
          </>
        )}

        {step.at === 'asking' && (
          <View style={styles.asking} accessible accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.text} />
            <Txt variant="strong">{photo ? 'Looking at your plate…' : 'Opening your photo…'}</Txt>
          </View>
        )}

        {step.at === 'problem' && (
          <View style={styles.block}>
            <Txt variant="heading">That didn’t work</Txt>
            <Txt accessibilityLiveRegion="assertive">{PHOTO_PROBLEMS[step.problem]}</Txt>
            <Button kind="quiet" label="Key and model" onPress={() => router.push('/photo-key')} />
          </View>
        )}

        {step.at === 'check' && step.guesses.length > 0 && (
          <>
            <Txt color="muted">
              The AI guessed these amounts. A photo can’t show oil, ghee or how deep a bowl is, so
              change what looks off.
            </Txt>
            <View style={styles.list}>
              {step.guesses.map((guess, i) => (
                <Animated.View
                  key={guess.food.key}
                  entering={FadeInDown.delay(i * 70).duration(250)}
                  layout={LinearTransition.duration(200)}>
                  <GuessCard
                    guess={guess}
                    onChange={(next) =>
                      setStep({ ...step, guesses: step.guesses.map((old, at) => (at === i ? next : old)) })
                    }
                    onRemove={() => setStep({ ...step, guesses: step.guesses.filter((_, at) => at !== i) })}
                  />
                </Animated.View>
              ))}
            </View>
          </>
        )}
        {step.at === 'check' && step.guesses.length === 0 && (
          <View style={styles.block}>
            <Txt variant="heading">Nothing to add</Txt>
            <Txt>Try another photo, closer and with more light, or add it by hand.</Txt>
            {byHand}
          </View>
        )}
        {step.at === 'check' && step.unsure.length > 0 && (
          <View style={styles.block}>
            <Txt variant="strong">{`Couldn’t work out: ${step.unsure.join(', ')}`}</Txt>
            <Txt color="muted">Add these by hand after this.</Txt>
          </View>
        )}
        {step.at === 'check' && step.guesses.length > 0 && <View>{pick(false)}</View>}
      </Screen>
    </View>
  );
}

/** Tall photos are cut a little, so what comes under them stays in sight. */
const shape = ({ width, height }: FoodPhoto) => Math.max(0.85, width / height);

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.base },
  footer: { gap: space.xs },
  total: { textAlign: 'center', paddingBottom: space.s },
  photo: { width: '100%', borderRadius: radius.l, backgroundColor: colors.surface },
  small: { height: 150 },
  asking: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.m },
  block: { gap: space.s, padding: space.m + space.xs, borderRadius: radius.l, backgroundColor: colors.surface },
  list: { gap: space.s },
});
