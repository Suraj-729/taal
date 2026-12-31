import * as Haptics from 'expo-haptics';
import { useRef } from 'react';
import type { AccessibilityActionEvent, GestureResponderEvent } from 'react-native';

interface Input {
  count: number;
  selected: number | null;
  onSelect: (index: number | null) => void;
  /** The item nearest to a touch, given how far across the chart it is. */
  nearest: (x: number) => number;
}

/**
 * Touch and slide along a chart to read it. Bars and dots are far too small to hit one by one, so
 * the whole chart listens and picks the nearest. Touching the picked one again lets go of it.
 */
export function useScrub({ count, selected, onSelect, nearest }: Input) {
  const letGo = useRef(false);

  const pick = (index: number) => {
    if (index === selected) return;
    void Haptics.selectionAsync();
    onSelect(index);
  };
  const at = (event: GestureResponderEvent) =>
    Math.min(count - 1, Math.max(0, nearest(event.nativeEvent.locationX)));

  return {
    onStartShouldSetResponder: () => count > 0,
    onMoveShouldSetResponder: () => count > 0,
    onResponderGrant: (event: GestureResponderEvent) => {
      const index = at(event);
      letGo.current = index === selected;
      pick(index);
    },
    onResponderMove: (event: GestureResponderEvent) => {
      const index = at(event);
      if (index !== selected) letGo.current = false;
      pick(index);
    },
    onResponderRelease: () => {
      if (letGo.current) onSelect(null);
    },
    // Swiping up or down over a chart still scrolls the page.
    onResponderTerminationRequest: () => true,
    accessible: true,
    accessibilityRole: 'adjustable' as const,
    accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
    onAccessibilityAction: ({ nativeEvent }: AccessibilityActionEvent) => {
      const by = nativeEvent.actionName === 'increment' ? 1 : -1;
      const from = selected ?? (by === 1 ? -1 : count);
      if (count > 0) pick(Math.min(count - 1, Math.max(0, from + by)));
    },
  };
}
