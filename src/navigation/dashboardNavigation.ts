import { CommonActions, NavigationProp, ParamListBase } from '@react-navigation/native';

export type DashboardTab = 'HomeScreen' | 'BannerScreen' | 'InsightsScreen' | 'ProfileScreen';

export const resetToDashboard = (
  navigation: NavigationProp<ParamListBase>,
  tab: DashboardTab = 'HomeScreen',
  offerTab?: 'calendar' | 'banner' | 'offer' | 'drafts' | 'expired',
) => {
  navigation.dispatch(
    CommonActions.reset({
      index: 0,
      routes: [
        {
          name: 'BottomStack',
          params: {
            dashboardTab: tab,
            offerTab,
          },
        },
      ],
    }),
  );
};

export const openFreshScratchOffer = (navigation: NavigationProp<ParamListBase>) => {
  navigation.dispatch(
    CommonActions.reset({
      index: 1,
      routes: [
        { name: 'BottomStack', params: { dashboardTab: 'HomeScreen' } },
        { name: 'AddOfferScreen', params: { entryType: 'offer', freshToken: Date.now() } },
      ],
    }),
  );
};
