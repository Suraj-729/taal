import { StyleSheet, View } from 'react-native';

import { colors, GUTTER, space } from '@/theme';

import { Button } from './Button';
import { Txt } from './Txt';

interface Props {
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}

/** Full-screen error, empty or permission message. */
export function StateScreen({ title, body, action }: Props) {
  return (
    <View style={styles.screen}>
      <Txt variant="title" accessibilityRole="header">
        {title}
      </Txt>
      <Txt color="muted">{body}</Txt>
      {action && <Button label={action.label} onPress={action.onPress} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    gap: space.l,
    paddingHorizontal: GUTTER,
    backgroundColor: colors.base,
  },
});
