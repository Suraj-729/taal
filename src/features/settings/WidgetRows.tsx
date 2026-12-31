import { useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';

import { Txt } from '@/components/Txt';
import { allowClosedSteps, closedStepsAllowed, placeWidget, widgetCount } from '@/services/widget';
import { space } from '@/theme';

import { Group, LinkRow } from './Row';

/** Puts the widget on the home screen, and lets it count steps while the app is closed. */
export function WidgetGroup() {
  const [count, setCount] = useState(widgetCount);
  const [closed, setClosed] = useState<boolean | null>(null);
  const [byHand, setByHand] = useState(false);

  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      setCount(widgetCount());
      closedStepsAllowed()
        .then((allowed) => mounted && setClosed(allowed))
        .catch((error: unknown) => console.warn('Could not check the widget’s steps', error));
    };
    refresh();
    // Adding a widget and answering a permission both happen outside the app.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  if (count === null) return null;

  const allow = () => {
    allowClosedSteps()
      .then(setClosed)
      .catch((error: unknown) => console.warn('Could not ask for the widget’s steps', error));
  };

  return (
    <Group title="Home screen widget">
      <LinkRow
        label="Widget"
        value={count > 0 ? 'On your home screen' : 'Tap to add'}
        onPress={() => setByHand(!placeWidget())}
      />
      {closed !== null && (
        <LinkRow
          label="Count steps while closed"
          value={closed ? 'Allowed' : 'Tap to allow'}
          onPress={allow}
        />
      )}
      <Txt variant="small" color="muted" accessibilityLiveRegion="polite" style={styles.note}>
        {byHand
          ? 'Your home screen needs you to add it. Hold an empty spot on it, tap Widgets, then find Taal.'
          : 'Steps, food, water and your streak, without opening Taal. Anyone who can see your home screen can see them too.'}
      </Txt>
    </Group>
  );
}

const styles = StyleSheet.create({ note: { paddingTop: space.xs, paddingBottom: space.s } });
