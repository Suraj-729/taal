import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { Canvas, Group, useFont } from '@shopify/react-native-skia';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Easing, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Checker } from '@/components/Checker';
import { Screen } from '@/components/Screen';
import { Segmented } from '@/components/Segmented';
import { StateScreen } from '@/components/StateScreen';
import { Txt } from '@/components/Txt';
import type { Run, Settings } from '@/db/types';
import { CARD, CardArt, type CardFonts } from '@/features/run/CardArt';
import { StickerPicker } from '@/features/run/StickerPicker';
import { stickerOf } from '@/features/run/stickers';
import { formatKm, type RunPoint } from '@/logic/run';
import { canSaveFiles } from '@/services/files';
import { saveCard, shareCard } from '@/services/runCard';
import { useApp } from '@/store/app';
import { useSavedRun } from '@/store/useSavedRun';
import { colors, GUTTER, radius, space } from '@/theme';

const close = () => (router.canGoBack() ? router.back() : router.replace('/run'));

const BACKGROUNDS = [
  { value: 'on', label: 'Background' },
  { value: 'off', label: 'No background' },
] as const;
const RUN_MS = 1800;
/** Height of the title, the choices and the buttons together. */
const CONTROLS = 430;
const SMALLEST = 180;

export default function ShareRun() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const saved = useSavedRun(Number(id));
  const huge = useFont(BricolageGrotesque_800ExtraBold, 330);
  const line = useFont(BricolageGrotesque_800ExtraBold, 60);

  if (saved.status === 'missing') {
    return (
      <StateScreen
        title="That run isn’t here"
        body="It may have been deleted."
        action={{ label: 'Go back', onPress: close }}
      />
    );
  }
  if (saved.status === 'error') {
    return (
      <StateScreen
        title="This run didn’t open"
        body="It is still saved on this phone."
        action={{ label: 'Try again', onPress: saved.reload }}
      />
    );
  }
  if (saved.status !== 'ready' || !huge || !line) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.text} accessibilityLabel="Making your card" />
      </View>
    );
  }
  return <Card run={saved.run} points={saved.points} fonts={{ huge, line }} />;
}

function Card({ run, points, fonts }: { run: Run; points: RunPoint[]; fonts: CardFonts }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const settings = useApp((state) => state.settings);
  const updateSettings = useApp((state) => state.updateSettings);
  const [busy, setBusy] = useState<'share' | 'save' | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const background = settings.cardBackground;
  const sticker = stickerOf(settings.cardSticker);

  // The emoji runs the route each time a new one is picked, then stays at the finish.
  const still = useReducedMotion();
  const drawn = useSharedValue(still ? 1 : 0);
  const runs = !still && sticker.emoji !== null;
  useEffect(() => {
    if (!runs) {
      drawn.set(1);
      return;
    }
    drawn.set(0);
    drawn.set(withDelay(200, withTiming(1, { duration: RUN_MS, easing: Easing.inOut(Easing.quad) })));
  }, [drawn, runs, sticker.key]);

  const change = (patch: Partial<Settings>) => {
    setNote(null);
    updateSettings(patch).catch((error: unknown) => {
      console.error('Could not save the card’s look', error);
      setNote('That choice didn’t save. Please try again.');
    });
  };

  const act = async (kind: 'share' | 'save') => {
    setNote(null);
    setBusy(kind);
    try {
      const card = { run, points, fonts, background, sticker };
      if (kind === 'share') await shareCard(card);
      else setNote(`Saved to your gallery, in ${await saveCard(card)}`);
    } catch (error) {
      console.error('Could not make the card', error);
      setNote(kind === 'share' ? 'The card didn’t open. Please try again.' : 'The card didn’t save. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  // On a short screen the card gives way, so the choices under it stay in sight.
  const room = Math.max(SMALLEST, Math.min(height * 0.46, height - insets.top - insets.bottom - CONTROLS));
  const shownWidth = Math.min(width - 2 * GUTTER, (room * CARD.width) / CARD.height);
  const scale = shownWidth / CARD.width;
  const shownHeight = CARD.height * scale;

  return (
    <Screen
      title="Your card"
      corner={{ label: 'Done', onPress: close }}
      footer={
        <View style={{ paddingBottom: insets.bottom + space.s }}>
          {note && (
            <Txt variant="strong" accessibilityLiveRegion="polite" style={styles.note}>
              {note}
            </Txt>
          )}
          <Button label="Share" busy={busy === 'share'} disabled={busy === 'save'} onPress={() => void act('share')} />
          {canSaveFiles() && (
            <Button
              kind="quiet"
              label="Save to gallery"
              busy={busy === 'save'}
              disabled={busy === 'share'}
              onPress={() => void act('save')}
            />
          )}
        </View>
      }>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Your card: ${formatKm(run.distanceM)} kilometres, ${background ? 'on a lime background' : 'without a background'}${sticker.emoji === null ? '' : `, ${sticker.name.toLowerCase()} at the finish`}`}
        style={[styles.card, { width: shownWidth, height: shownHeight }]}>
        {!background && <Checker width={shownWidth} height={shownHeight} />}
        <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
          <Group transform={[{ scale }]}>
            <CardArt run={run} points={points} fonts={fonts} background={background} sticker={sticker} drawn={drawn} />
          </Group>
        </Canvas>
      </View>
      <Segmented
        label="Background"
        options={BACKGROUNDS}
        value={background ? 'on' : 'off'}
        onChange={(value) => change({ cardBackground: value === 'on' })}
      />
      <StickerPicker value={sticker.key} onChange={(cardSticker) => change({ cardSticker })} />
      <Txt variant="small" color="muted">
        {background
          ? 'The card shows the shape of your route with no map or place names.'
          : 'Save it, then add it to a photo or story as a sticker. Some chat apps fill the empty part with a colour of their own.'}
      </Txt>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, backgroundColor: colors.base, justifyContent: 'center' },
  card: { alignSelf: 'center', borderRadius: radius.l, overflow: 'hidden' },
  note: { textAlign: 'center', paddingBottom: space.s },
});
