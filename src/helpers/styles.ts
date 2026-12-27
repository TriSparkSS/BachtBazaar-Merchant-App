import { Dimensions, Platform } from 'react-native';
import { getInitialSafeBottom, getInitialSafeTop, getTabBarHeight } from './safeArea';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

/** @deprecated Prefer useTabBarHeight() — kept for legacy layout math. */
const bottomBarHeight = getTabBarHeight(getInitialSafeBottom());

/** @deprecated Prefer ScreenSafeArea or useSafeAreaInsets — kept for legacy imports. */
const safeTop = getInitialSafeTop();

const colors = {
    bg: '#ffffff',
    black: '#000000',
    darkgreen: '#38B44A',
    lightgreen: '#56BE15',
    red: '#CC0000',
    redOrange: '#E31C5F',
    blue: '#2563EB',
    accentBlue: '#2563EB',
    accentBlueDark: '#1D4ED8',
    accentBlueLight: '#3B82F6',
    white: '#ffffff',
    combinedColor: '#EDFBF8',
    darkblue: '#1B202D',
    gray: '#292F3F',
    darkGray: '#333333',
    lightGray: '#666666',
    lighterGray: '#999999',
    searchBg: '#F5F5F5',
    orange: '#FF6B00',
    orangeDark: '#E85D00',
    orangeLight: '#FF8534',
    primary: '#2563EB',
    primaryDark: '#1D4ED8',
    primaryLight: '#3B82F6',
    darkpink: '#4B164C',
    lightpink: '#E31C5F',
    yellow: '#FFD93D',
    gradientRed: '#E53935',
    gradientOrange: '#1D4ED8',
    gradientBlue: '#2563EB',
    pastelYellow: '#FFF3E0',
    pastelPurple: '#F3E5F5',
    pastelBlue: '#EFF6FF',
    pastelGreen: '#E8F5E9',
    pastelOrange: '#FFF4EB',
    borderGray: '#E0E0E0'
};

const fonts = {
    REGULAR: 'Poppins-Regular',
    MEDIUM: 'Poppins-Medium',
    SEMIBOLD: 'Poppins-SemiBold',
    BOLD: 'Poppins-SemiBold',
    ITALIC: 'Poppins-Italic',
    BOLD_ITALIC: 'Poppins-SemiBoldItalic',
};

export { screenWidth, screenHeight, colors, fonts, bottomBarHeight, safeTop };
