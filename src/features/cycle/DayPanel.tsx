import { StyleSheet, View } from 'react-native';

import { Txt } from '@/components/Txt';
import { FLOWS, SYMPTOMS, type DiaryDay } from '@/logic/cycle';
import { space } from '@/theme';

import { Chip } from './Chip';
import { FLOW_WORDS, SYMPTOM_WORDS } from './words';

interface Props {
  title: string;
  entry: DiaryDay;
  onChange: (entry: DiaryDay) => void;
}

/** What one day was like. Every tap is saved at once. */
export function DayPanel({ title, entry, onChange }: Props) {
  const { flow, symptoms = [] } = entry;
  return (
    <View style={styles.all}>
      <Txt variant="heading" accessibilityRole="header">
        {title}
      </Txt>
      <View style={styles.part}>
        <Txt color="muted">Bleeding</Txt>
        <View accessibilityRole="radiogroup" accessibilityLabel="Bleeding" style={styles.chips}>
          <Chip label="None" role="radio" selected={flow === undefined} onPress={() => onChange({ ...entry, flow: undefined })} />
          {FLOWS.map((each) => (
            <Chip
              key={each}
              label={FLOW_WORDS[each]}
              role="radio"
              selected={flow === each}
              onPress={() => onChange({ ...entry, flow: each })}
            />
          ))}
        </View>
      </View>
      <View style={styles.part}>
        <Txt color="muted">How you feel, tap all that fit</Txt>
        <View style={styles.chips}>
          {SYMPTOMS.map((each) => {
            const on = symptoms.includes(each);
            return (
              <Chip
                key={each}
                label={SYMPTOM_WORDS[each]}
                role="checkbox"
                selected={on}
                onPress={() =>
                  onChange({ ...entry, symptoms: on ? symptoms.filter((s) => s !== each) : [...symptoms, each] })
                }
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: space.m },
  part: { gap: space.s },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
});
