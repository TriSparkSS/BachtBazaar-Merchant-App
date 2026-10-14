import { Platform, StatusBar } from 'react-native';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';

/** Tab bar content height (icons + labels), excluding device bottom inset. */
export const TAB_BAR_CONTENT_HEIGHT = 58;

export const getInitialSafeTop = (): number =>
  initialWindowMetrics?.insets.top ??
  (Platform.OS === 'android' ? StatusBar.currentHeight ?? 24 : 0);

export const getInitialSafeBottom = (): number => initialWindowMetrics?.insets.bottom ?? 0;

export const getTabBarHeight = (bottomInset: number): number => {
  const safeBottom = Math.max(bottomInset, Platform.OS === 'android' ? 8 : 4);
  return TAB_BAR_CONTENT_HEIGHT + safeBottom + 14;
};

export const useTabBarHeight = (): number => {
  const insets = useSafeAreaInsets();
  return getTabBarHeight(insets.bottom);
};

/** Scroll padding for screens shown above the bottom tab bar. */
export const useBottomTabScrollPadding = (extra = 20): number => {
  const tabBarHeight = useTabBarHeight();
  return tabBarHeight + extra;
};

export {
  getFooterBottomInset,
  STICKY_FOOTER_BASE_HEIGHT,
  useSafeBottomPadding,
  useStickyFooterScrollPadding,
} from '../components/ScreenFooter';

export const useScreenInsets = () => useSafeAreaInsets();
