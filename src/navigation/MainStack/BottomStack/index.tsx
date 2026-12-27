import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Screens from '../../../screens';
import { BottomBar } from '../../../components';
import { colors } from '../../../helpers/styles';
import { BottomTabName, BottomTabProvider, getRememberedDashboardTab, rememberDashboardTab, useBottomTabContext } from './BottomTabContext';

const TAB_LABEL_MAP: Record<BottomTabName, 'Home' | 'Offers' | 'Insights' | 'Profile'> = {
  HomeScreen: 'Home',
  BannerScreen: 'Offers',
  InsightsScreen: 'Insights',
  ProfileScreen: 'Profile',
};

const TAB_SCREENS: { name: BottomTabName; Component: React.ComponentType }[] = [
  { name: 'HomeScreen', Component: Screens.HomeScreen },
  { name: 'BannerScreen', Component: Screens.BannerScreen },
  { name: 'InsightsScreen', Component: Screens.InsightsScreen },
  { name: 'ProfileScreen', Component: Screens.ProfileScreen },
];

const BottomTabLayers = () => {
  const { activeTab } = useBottomTabContext()!;

  return (
    <View style={styles.container}>
      {TAB_SCREENS.map(({ name, Component }) => {
        const isActive = activeTab === name;
        return (
          <View
            key={name}
            style={[styles.layer, isActive ? styles.layerActive : styles.layerHidden]}
            pointerEvents={isActive ? 'auto' : 'none'}
            collapsable={false}
          >
            <Component />
          </View>
        );
      })}
    </View>
  );
};

const BottomTabShell = () => {
  const { activeTab } = useBottomTabContext()!;
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.shell, { paddingTop: insets.top }]}>
      <View style={styles.contentArea}>
        <BottomTabLayers />
      </View>
      <View style={styles.bottomBarWrap}>
        <BottomBar activeTab={TAB_LABEL_MAP[activeTab]} />
      </View>
    </View>
  );
};

export const BottomStack = () => {
  const route = useRoute<any>();
  const explicitTab = route.params?.dashboardTab as BottomTabName | undefined;
  if (explicitTab) rememberDashboardTab(explicitTab);
  const dashboardTab = explicitTab || getRememberedDashboardTab();
  const offerTab = route.params?.offerTab || '';

  return (
    <BottomTabProvider initialTab={dashboardTab} key={`${dashboardTab}-${offerTab}`}>
      <BottomTabShell />
    </BottomTabProvider>
  );
};

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  contentArea: {
    flex: 1,
    overflow: 'hidden',
  },
  bottomBarWrap: {
    zIndex: 20,
    elevation: 20,
    backgroundColor: '#FFFFFF',
  },
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  layer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.bg,
  },
  layerActive: {
    opacity: 1,
    zIndex: 1,
  },
  layerHidden: {
    opacity: 0,
    zIndex: 0,
  },
});
