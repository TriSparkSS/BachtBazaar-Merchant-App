import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { StyleSheet } from 'react-native';
import { colors } from '../../helpers/styles';
import AccountAccessGuard from '../../components/AccountAccessGuard';
import { AccountNavigationGuard } from '../../helpers/accountNavigationGuard';
import { BottomStack } from './BottomStack';
import screens from '../../screens';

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
                <MainStackNav.Screen component={screens.AddOfferScreen} name={'AddOfferScreen'} />
                <MainStackNav.Screen component={screens.OfferTemplateEditorScreen} name={'OfferTemplateEditorScreen'} />
                <MainStackNav.Screen component={screens.OfferCatalogPickerScreen} name={'OfferCatalogPickerScreen'} />
                <MainStackNav.Screen component={screens.AddProductScreen} name={'AddProductScreen'} />
                <MainStackNav.Screen component={screens.ProductListScreen} name={'ProductListScreen'} />
                <MainStackNav.Screen component={screens.ProductDetailScreen} name={'ProductDetailScreen'} />
                <MainStackNav.Screen component={screens.ServiceListScreen} name={'ServiceListScreen'} />
                <MainStackNav.Screen component={screens.ServiceDetailScreen} name={'ServiceDetailScreen'} />
                <MainStackNav.Screen component={screens.AddServiceScreen} name={'AddServiceScreen'} />
                <MainStackNav.Screen component={screens.CalendarOverviewScreen} name={'CalendarOverviewScreen'} />
                <MainStackNav.Screen component={screens.BannerDetailScreen} name={'BannerDetailScreen'} />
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
