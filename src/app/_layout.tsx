import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { StateScreen } from '@/components/StateScreen';
import { BadgeToast } from '@/features/badges/BadgeToast';
import { clearLeftovers } from '@/services/files';
import { setUpReminders } from '@/services/reminders';
import { useApp } from '@/store/app';
import { startBadges } from '@/store/badges';
import { startReminders } from '@/store/reminders';
import { startWidget } from '@/store/widget';
import { colors } from '@/theme';

void SplashScreen.preventAutoHideAsync();
setUpReminders();

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.base, card: colors.base, text: colors.text },
};

export default function RootLayout() {
  const status = useApp((state) => state.status);
  const load = useApp((state) => state.load);
  const onboarded = useApp((state) => state.profile !== null && state.weights.length > 0);
  // If a font fails to load the app still opens, in the system font.
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
    Inter_400Regular,
    Inter_600SemiBold,
  });

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    clearLeftovers();
    const stops = [startWidget(), startReminders(), startBadges()];
    return () => stops.forEach((stop) => stop());
  }, []);

  const ready = (fontsLoaded || fontError !== null) && status !== 'loading';
  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null; // the splash screen is still covering this

  return (
    <GestureHandlerRootView style={styles.root}>
      <StatusBar style="light" />
      {status === 'error' ? (
        <StateScreen
          title="We couldn’t open your data"
          body="Nothing has been deleted. This can happen when the phone is out of space. Free some up, then try again."
          action={{ label: 'Try again', onPress: () => void load() }}
        />
      ) : (
        <ThemeProvider value={theme}>
          <Stack
            screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.base } }}>
            <Stack.Protected guard={!onboarded}>
              <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
            </Stack.Protected>
            <Stack.Protected guard={onboarded}>
              <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
              <Stack.Screen name="settings" />
              <Stack.Screen name="reminders" />
              <Stack.Screen name="badges" />
              {/* Swiping back by accident in the middle of a run would be no fun. */}
              <Stack.Screen
                name="run/live"
                options={{ animation: 'slide_from_bottom', gestureEnabled: false }}
              />
              <Stack.Screen name="run/[id]" />
              <Stack.Screen name="run/share" options={{ animation: 'slide_from_bottom' }} />
              <Stack.Screen name="run/recover" options={{ animation: 'fade', gestureEnabled: false }} />
              <Stack.Screen name="food/add" options={{ animation: 'slide_from_bottom' }} />
              <Stack.Screen name="food/[key]" options={{ animation: 'slide_from_bottom' }} />
              <Stack.Screen name="food/new" options={{ animation: 'slide_from_bottom' }} />
              <Stack.Screen name="food/photo" options={{ animation: 'slide_from_bottom' }} />
              <Stack.Screen name="photo-key" />
              <Stack.Screen name="cycle" />
              <Stack.Screen name="doctor" />
              <Stack.Screen name="edit/[field]" options={{ animation: 'slide_from_bottom' }} />
            </Stack.Protected>
          </Stack>
          {onboarded && <BadgeToast />}
        </ThemeProvider>
      )}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1, backgroundColor: colors.base } });
