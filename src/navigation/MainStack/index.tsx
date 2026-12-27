import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { StyleSheet } from 'react-native';
import { colors } from '../../helpers/styles';
import AccountAccessGuard from '../../components/AccountAccessGuard';
import { AccountNavigationGuard } from '../../helpers/accountNavigationGuard';
import { BottomStack } from './BottomStack';
import screens from '../../screens';
import UserMilestoneDetailScreen from '../../screens/MainFlow/Bottombar/Home/UserMilestoneDetailScreen';
import MerchantNotificationsScreen from '../../screens/MainFlow/Bottombar/Home/MerchantNotificationsScreen';

import CustomerJournalListScreen from '../../screens/MainFlow/Bottombar/Home/CustomerJournalListScreen';
import CustomerJournalFormScreen from '../../screens/MainFlow/Bottombar/Home/CustomerJournalFormScreen';
import CustomerJournalDetailScreen from '../../screens/MainFlow/Bottombar/Home/CustomerJournalDetailScreen';

const MainStackNav = createStackNavigator();

export const MainStack = () => {
    return (
        <AccountAccessGuard>
            <MainStackNav.Navigator
                screenOptions={{
                    headerShown: false,
                    cardStyle: styles.container
                }}
                initialRouteName={'BottomStack'}
            >
                <MainStackNav.Screen component={BottomStack} name={'BottomStack'} />
                <MainStackNav.Screen component={screens.MerchantOnBoarding} name={'MerchantOnBoarding'} />
                <MainStackNav.Screen component={screens.EditProfile} name={'EditProfile'} />
                <MainStackNav.Screen component={screens.BusinessDocumentation} name={'BusinessDocumentation'} />
                <MainStackNav.Screen component={screens.ShopDetails} name={'ShopDetails'} />
                <MainStackNav.Screen component={screens.FinalizingDetails} name={'FinalizingDetails'} />
                <MainStackNav.Screen component={screens.MapPicker} name={'MapPicker'} />
                <MainStackNav.Screen component={screens.BusinessAddress} name={'BusinessAddress'} />
                <MainStackNav.Screen component={screens.StoreFrontPhoto} name={'StoreFrontPhoto'} />
                <MainStackNav.Screen component={screens.AddOfferScreen} name={'AddOfferScreen'} />
                <MainStackNav.Screen component={screens.OfferCameraScreen} name={'OfferCameraScreen'} />
                <MainStackNav.Screen component={screens.CreateComboOfferScreen} name={'CreateComboOfferScreen'} />
                <MainStackNav.Screen component={screens.CreateFirstOfferScreen} name={'CreateFirstOfferScreen'} />
                <MainStackNav.Screen component={screens.ComboOffersScreen} name={'ComboOffersScreen'} />
                <MainStackNav.Screen component={screens.CreateBannerScreen} name={'CreateBannerScreen'} />
                <MainStackNav.Screen component={screens.CreateCalendarOfferScreen} name={'CreateCalendarOfferScreen'} />
                <MainStackNav.Screen component={screens.OfferTemplateEditorScreen} name={'OfferTemplateEditorScreen'} />
                <MainStackNav.Screen component={screens.OfferCatalogPickerScreen} name={'OfferCatalogPickerScreen'} />
                <MainStackNav.Screen component={screens.AddProductScreen} name={'AddProductScreen'} />
                <MainStackNav.Screen component={screens.ProductListScreen} name={'ProductListScreen'} />
                <MainStackNav.Screen component={screens.ProductDetailScreen} name={'ProductDetailScreen'} />
                <MainStackNav.Screen component={screens.ServiceListScreen} name={'ServiceListScreen'} />
                <MainStackNav.Screen component={screens.ServiceDetailScreen} name={'ServiceDetailScreen'} />
                <MainStackNav.Screen component={screens.AddServiceScreen} name={'AddServiceScreen'} />
                <MainStackNav.Screen component={screens.AddCatalogServiceScreen} name={'AddCatalogServiceScreen'} />
                <MainStackNav.Screen component={screens.CalendarOverviewScreen} name={'CalendarOverviewScreen'} />
                <MainStackNav.Screen component={screens.BannerDetailScreen} name={'BannerDetailScreen'} />
                <MainStackNav.Screen component={screens.BulkOffersScreen} name={'BulkOffersScreen'} />
                <MainStackNav.Screen component={screens.OfferClaimedUsersScreen} name={'OfferClaimedUsersScreen'} />
                <MainStackNav.Screen component={screens.OfferQrScanScreen} name={'OfferQrScanScreen'} />
                <MainStackNav.Screen component={screens.RepublishExpiredOfferScreen} name={'RepublishExpiredOfferScreen'} />
                <MainStackNav.Screen component={screens.CreateMerchantGoalScreen} name={'CreateMerchantGoalScreen'} />
                <MainStackNav.Screen component={screens.CustomizeOfferQrScreen} name={'CustomizeOfferQrScreen'} />
                <MainStackNav.Screen component={screens.SelectMilestoneUserScreen} name={'SelectMilestoneUserScreen'} />
                <MainStackNav.Screen component={screens.CreateUserMilestoneScreen} name={'CreateUserMilestoneScreen'} />
                <MainStackNav.Screen component={screens.UserMilestonesScreen} name={'UserMilestonesScreen'} />
                <MainStackNav.Screen component={UserMilestoneDetailScreen} name={'UserMilestoneDetailScreen'} />
                <MainStackNav.Screen component={MerchantNotificationsScreen} name={'MerchantNotificationsScreen'} />
                <MainStackNav.Screen component={CustomerJournalListScreen} name={'CustomerJournalListScreen'} />
                <MainStackNav.Screen component={CustomerJournalFormScreen} name={'CustomerJournalFormScreen'} />
                <MainStackNav.Screen component={CustomerJournalDetailScreen} name={'CustomerJournalDetailScreen'} />
                <MainStackNav.Screen component={screens.UserRequestsListScreen} name={'UserRequestsListScreen'} />
                <MainStackNav.Screen component={screens.SubmitUserRequestOfferScreen} name={'SubmitUserRequestOfferScreen'} />
                <MainStackNav.Screen component={screens.MerchantBidHistoryDetailScreen} name={'MerchantBidHistoryDetailScreen'} />
                <MainStackNav.Screen component={screens.StoreQrCodeScreen} name={'StoreQrCodeScreen'} />
                <MainStackNav.Screen component={screens.LeagueDashboardScreen} name={'LeagueDashboardScreen'} />
                <MainStackNav.Screen component={screens.LeagueLevelsScreen} name={'LeagueLevelsScreen'} />
                <MainStackNav.Screen component={screens.LeagueLevelDetailScreen} name={'LeagueLevelDetailScreen'} />
                <MainStackNav.Screen component={screens.LeagueLeaderboardScreen} name={'LeagueLeaderboardScreen'} />
                <MainStackNav.Screen component={screens.NotificationSettingsScreen} name={'NotificationSettingsScreen'} />
                <MainStackNav.Screen component={screens.HomeDeliverySettingsScreen} name={'HomeDeliverySettingsScreen'} />
                <MainStackNav.Screen component={screens.DeliveryOrdersScreen} name={'DeliveryOrdersScreen'} />
                <MainStackNav.Screen component={screens.DeliveryOrderDetailScreen} name={'DeliveryOrderDetailScreen'} />
                <MainStackNav.Screen component={screens.LegalDocumentScreen} name={'LegalDocumentScreen'} />
                <MainStackNav.Screen component={screens.HelpCenterScreen} name={'HelpCenterScreen'} />
                <MainStackNav.Screen component={screens.RequestCallSupportScreen} name={'RequestCallSupportScreen'} />
                <MainStackNav.Screen component={screens.HelpFaqScreen} name={'HelpFaqScreen'} />
                <MainStackNav.Screen component={screens.HelpVideoTutorialsScreen} name={'HelpVideoTutorialsScreen'} />
                <MainStackNav.Screen component={screens.HelpArticlesListScreen} name={'HelpArticlesListScreen'} />
                <MainStackNav.Screen component={screens.HelpArticleDetailScreen} name={'HelpArticleDetailScreen'} />
                <MainStackNav.Screen component={screens.SettingsScreen} name={'SettingsScreen'} />
                <MainStackNav.Screen component={screens.ShopSettingsScreen} name={'ShopSettingsScreen'} />
                <MainStackNav.Screen component={screens.MerchantStoreProfileScreen} name={'MerchantStoreProfileScreen'} />
                <MainStackNav.Screen component={screens.LanguageSettingsScreen} name={'LanguageSettingsScreen'} />
                <MainStackNav.Screen component={screens.AccountSettingsScreen} name={'AccountSettingsScreen'} />
                <MainStackNav.Screen component={screens.StoreVisibilityRadiusScreen} name={'StoreVisibilityRadiusScreen'} />
                <MainStackNav.Screen component={screens.CoinWalletScreen} name={'CoinWalletScreen'} />
                <MainStackNav.Screen component={screens.CoinHistoryScreen} name={'CoinHistoryScreen'} />
                <MainStackNav.Screen component={screens.CoinTransactionDetailScreen} name={'CoinTransactionDetailScreen'} />
            </MainStackNav.Navigator>
            <AccountNavigationGuard />
        </AccountAccessGuard>
    );
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: colors.white
    }
});
