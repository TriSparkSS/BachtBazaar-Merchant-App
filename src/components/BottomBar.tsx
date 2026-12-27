import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../helpers/styles';
import { BottomTabName, useBottomTabContext } from '../navigation/MainStack/BottomStack/BottomTabContext';
import { useAppContext } from '../context/AppContext';
import { runIfAccountActive } from '../helpers/accountNavigationGuard';

interface BottomBarProps {
  activeTab?: 'Home' | 'Offers' | 'Calendar' | 'Insights' | 'Profile';
  onTabPress?: (tab: string) => void;
}

const TAB_WIDTH = Dimensions.get('window').width / 5;
const SPOTLIGHT_HEIGHT = 52;
const INDICATOR_WIDTH = TAB_WIDTH * 0.8;
const TOP_INSET = (TAB_WIDTH - INDICATOR_WIDTH) / 2;

const points = [
  `${TOP_INSET},0`,
  `${TAB_WIDTH - TOP_INSET},0`,
  `${TAB_WIDTH},${SPOTLIGHT_HEIGHT}`,
  `0,${SPOTLIGHT_HEIGHT}`,
].join(' ');

const TrapezoidSpotlight = () => (
  <Svg
    width={TAB_WIDTH}
    height={SPOTLIGHT_HEIGHT}
    style={StyleSheet.absoluteFillObject}
    viewBox={`0 0 ${TAB_WIDTH} ${SPOTLIGHT_HEIGHT}`}
  >
    <Defs>
      <LinearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor="#2563EB" stopOpacity="0.25" />
        <Stop offset="0.7" stopColor="#2563EB" stopOpacity="0.08" />
        <Stop offset="1" stopColor="#2563EB" stopOpacity="0" />
      </LinearGradient>
    </Defs>
    <Polygon points={points} fill="url(#sg)" />
  </Svg>
);

const BOTTOM_TAB_ROUTE_MAP: Record<string, BottomTabName> = {
  Home: 'HomeScreen',
  Offers: 'BannerScreen',
  Insights: 'InsightsScreen',
  Profile: 'ProfileScreen',
};

const BottomBar: React.FC<BottomBarProps> = ({ activeTab = 'Home', onTabPress }) => {
  const navigation = useNavigation<any>();
  const bottomTabContext = useBottomTabContext();
  const { accountAccess } = useAppContext();
  const insets = useSafeAreaInsets();
  const slideX = useRef(new Animated.Value(0)).current;
  const bottomPadding = Math.max(insets.bottom, Platform.OS === 'android' ? 8 : 4);

  const tabs = [
    { name: 'Home', icon: 'home-variant-outline', activeIcon: 'home-variant', route: 'HomeScreen', stack: 'bottom' },
    { name: 'Offers', icon: 'ticket-percent-outline', activeIcon: 'ticket-percent', route: 'BannerScreen', stack: 'bottom' },
    { name: 'Calendar', icon: 'calendar-month-outline', activeIcon: 'calendar-month', route: 'CalendarOverviewScreen' },
    { name: 'Insights', icon: 'chart-donut', activeIcon: 'chart-donut', route: 'InsightsScreen', stack: 'bottom' },
    { name: 'Profile', icon: 'account-circle-outline', activeIcon: 'account-circle', route: 'ProfileScreen', stack: 'bottom' },
  ];

  const activeIndex = useMemo(
    () => Math.max(0, tabs.findIndex((tab) => tab.name === activeTab)),
    [activeTab],
  );
  const [displayIndex, setDisplayIndex] = useState(activeIndex);

  useEffect(() => {
    setDisplayIndex(activeIndex);
    Animated.timing(slideX, {
      toValue: activeIndex * TAB_WIDTH,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [activeIndex, slideX]);

  const performNavigate = (tab: any) => {
    if (onTabPress) {
      onTabPress(tab.name);
      return;
    }

    const bottomTabRoute = BOTTOM_TAB_ROUTE_MAP[tab.name];
    if (bottomTabContext && bottomTabRoute) {
      if (tab.name === 'Home' || tab.name === 'Profile' || accountAccess.isActive) {
        bottomTabContext.setActiveTab(bottomTabRoute);
        return;
      }
      runIfAccountActive(accountAccess, () => bottomTabContext.setActiveTab(bottomTabRoute));
      return;
    }

    if (tab.route) {
      if (tab.name === 'Home' || tab.name === 'Profile' || accountAccess.isActive) {
        navigation.navigate(tab.route);
        return;
      }
      runIfAccountActive(accountAccess, () => navigation.navigate(tab.route));
    }
  };

  const handlePress = (tab: any) => {
    const targetIndex = tabs.findIndex((t) => t.name === tab.name);
    if (targetIndex < 0) {
      performNavigate(tab);
      return;
    }

    // Start slider animation immediately and navigate at the same time.
    setDisplayIndex(targetIndex);
    Animated.timing(slideX, {
      toValue: targetIndex * TAB_WIDTH,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    performNavigate(tab);
  };

  return (
    <View style={[styles.container, { paddingBottom: bottomPadding }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.indicatorWrap,
          {
            transform: [{ translateX: slideX }],
          },
        ]}
      >
        <TrapezoidSpotlight />
        <View style={styles.topIndicator} />
      </Animated.View>

      {tabs.map((tab) => {
        const isActive = tabs[displayIndex]?.name === tab.name;
        return (
          <TouchableOpacity
            key={tab.name}
            style={styles.tab}
            onPress={() => handlePress(tab)}
            activeOpacity={0.7}
          >
            <MaterialCommunityIcons
              name={(isActive ? tab.activeIcon : tab.icon) as any}
              size={22}
              color={isActive ? colors.primary : '#64748B'}
            />
            <Text style={[styles.tabLabel, isActive && styles.activeTabLabel]}>{tab.name}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

export default BottomBar;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    width: '100%',
    backgroundColor: '#FFFFFF',
    paddingTop: 0,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    alignItems: 'flex-start',
    overflow: 'hidden',
  },
  indicatorWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: TAB_WIDTH,
    height: SPOTLIGHT_HEIGHT,
    alignItems: 'center',
  },
  tab: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingTop: 6,
    flex: 1,
    minHeight: SPOTLIGHT_HEIGHT,
    position: 'relative',
    zIndex: 2,
  },
  topIndicator: {
    position: 'absolute',
    top: 0,
    alignSelf: 'center',
    width: INDICATOR_WIDTH,
    height: 3,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: colors.primary,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#94A3B8',
  },
  activeTabLabel: {
    color: colors.primary,
  },
});
