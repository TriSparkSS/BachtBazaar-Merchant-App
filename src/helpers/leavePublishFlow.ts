import { CommonActions } from '@react-navigation/native';

export type MainTabTarget = 'HomeScreen' | 'BannerScreen' | 'InsightsScreen' | 'ProfileScreen';

export const leavePublishFlow = (
  navigation: { dispatch: (action: ReturnType<typeof CommonActions.navigate>) => void },
  tab: MainTabTarget,
) => {
  navigation.dispatch(
    CommonActions.navigate({
      name: 'BottomStack',
      params: { screen: tab },
      merge: true,
    }),
  );
};
