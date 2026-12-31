import { StyleSheet, View } from 'react-native';

import { Press } from '@/components/Press';
import { Txt } from '@/components/Txt';
import { METRICS, type Metric } from '@/logic/progress';
import { colors, radius, space, TOUCH } from '@/theme';

import { METRIC_WORDS } from './words';

/** What the chart shows. The picked one wears its own colour, the same as the chart below. */
export function MetricPicker({ value, onChange }: { value: Metric; onChange: (metric: Metric) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="What to show" style={styles.grid}>
      {METRICS.map((metric) => {
        const { name, tone } = METRIC_WORDS[metric];
        const picked = metric === value;
        return (
          <Press
            key={metric}
            accessibilityRole="radio"
            accessibilityLabel={name}
            accessibilityState={{ selected: picked, checked: picked }}
            onPress={() => onChange(metric)}
            style={[styles.choice, picked && { backgroundColor: colors[tone] }]}>
            <Txt variant="strong" color={picked ? 'ink' : 'text'} maxFontSizeMultiplier={1.3}>
              {name}
            </Txt>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  choice: {
    flexGrow: 1,
    flexBasis: '30%',
    minHeight: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
});
