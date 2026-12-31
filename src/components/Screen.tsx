import type { ReactNode, Ref } from 'react';
import { ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, GUTTER, space, TOUCH } from '@/theme';

import { Press } from './Press';
import { Txt } from './Txt';

interface Props {
  title: string;
  /** A text button in the top corner. */
  corner?: { label: string; onPress: () => void };
  /** Stays above the tab bar, in thumb reach. */
  footer?: ReactNode;
  scrollRef?: Ref<ScrollViewInstance>;
  onScrollTo?: (y: number) => void;
  children: ReactNode;
}

export function Screen({ title, corner, footer, scrollRef, onScrollTo, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <ScrollView
        ref={scrollRef}
        onScroll={onScrollTo && ((event) => onScrollTo(event.nativeEvent.contentOffset.y))}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.s }]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Txt variant="title" accessibilityRole="header" style={styles.title}>
            {title}
          </Txt>
          {corner && (
            <Press onPress={corner.onPress} accessibilityLabel={corner.label} style={styles.corner}>
              <Txt variant="strong">{corner.label}</Txt>
            </Press>
          )}
        </View>
        {children}
      </ScrollView>
      {footer && <View style={styles.footer}>{footer}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.base },
  content: { paddingHorizontal: GUTTER, paddingBottom: space.xl, gap: space.l },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  title: { flex: 1, minWidth: 0, paddingTop: 2 },
  corner: { minHeight: TOUCH, minWidth: TOUCH, justifyContent: 'center' },
  footer: { paddingHorizontal: GUTTER, paddingTop: space.s },
});
