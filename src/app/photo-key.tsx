import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Txt } from '@/components/Txt';
import { PhotoFacts, PhotoKeyForm } from '@/features/food/PhotoKeyForm';
import { usePhotoAi, usePhotoAiStatus } from '@/store/photoAi';
import { colors } from '@/theme';

/** Turning food photos on and off, and changing the key or the model. */
export default function PhotoKey() {
  const insets = useSafeAreaInsets();
  const status = usePhotoAiStatus();
  const remove = usePhotoAi((state) => state.remove);
  const [failed, setFailed] = useState(false);

  const turnOff = () => {
    setFailed(false);
    remove().catch((error: unknown) => {
      console.error('Could not remove the photo key', error);
      setFailed(true);
    });
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.screen}>
      <Screen
        title="Food photos"
        corner={{ label: 'Done', onPress: () => (router.canGoBack() ? router.back() : router.replace('/settings')) }}>
        <PhotoFacts />
        {status !== 'loading' && <PhotoKeyForm key={status} />}
        {failed && <Txt accessibilityLiveRegion="assertive">The key wasn’t removed. Please try again.</Txt>}
        <View style={{ paddingBottom: insets.bottom }}>
          {status === 'on' && <Button kind="quiet" label="Turn off and remove the key" onPress={turnOff} />}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.base } });
