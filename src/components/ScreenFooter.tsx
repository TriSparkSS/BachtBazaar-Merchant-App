import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const STICKY_FOOTER_BASE_HEIGHT = 74;

export const getFooterBottomInset = (bottomInset: number) =>
  Math.max(bottomInset, Platform.OS === 'android' ? 12 : 8);

export const useSafeBottomPadding = (extra = 0) => {
  const insets = useSafeAreaInsets();
  return getFooterBottomInset(insets.bottom) + extra;
};

export const useStickyFooterScrollPadding = (extra = 20) => {
  const bottomPad = useSafeBottomPadding();
  return STICKY_FOOTER_BASE_HEIGHT + bottomPad + extra;
};

type ScreenFooterProps = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Pin footer to bottom of screen. Set false when footer is last flex child. */
  absolute?: boolean;
  /** Back + Continue style row layout */
  row?: boolean;
};

const ScreenFooter = ({ children, style, absolute = true, row = false }: ScreenFooterProps) => {
  const insets = useSafeAreaInsets();
  const bottomInset = getFooterBottomInset(insets.bottom);

  return (
    <View
      style={[
        styles.footer,
        row && styles.footerRow,
        absolute && styles.footerAbsolute,
        { paddingBottom: 14 + bottomInset },
        style,
      ]}
    >
      {children}
    </View>
  );
};

export default ScreenFooter;

const styles = StyleSheet.create({
  footer: {
    paddingTop: 14,
    paddingHorizontal: 20,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerAbsolute: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
});
