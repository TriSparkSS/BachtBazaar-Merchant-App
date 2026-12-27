import React from "react";
import { createStackNavigator } from "@react-navigation/stack";
import screens from "../../screens";
import { StyleSheet } from "react-native";
import { colors } from "../../helpers/styles";


const AuthStackNav = createStackNavigator();

export const AuthStack = () => {
    return (
        <AuthStackNav.Navigator
            screenOptions={{
                headerShown: false,
                cardStyle: styles.container
            }}
            initialRouteName='Login'
        >
            <AuthStackNav.Screen component={screens.Login} name='Login' />
            <AuthStackNav.Screen component={screens.VerifyOTP} name='VerifyOTP' />
            <AuthStackNav.Screen component={screens.PasswordLogin} name='PasswordLogin' />
            <AuthStackNav.Screen component={screens.SecureAccount} name='SecureAccount' />
            <AuthStackNav.Screen component={screens.ForgotPasswordReset} name='ForgotPasswordReset' />
            <AuthStackNav.Screen component={screens.MerchantOnBoarding} name='MerchantOnBoarding' />
            <AuthStackNav.Screen component={screens.EditProfile} name='EditProfile' />
            <AuthStackNav.Screen component={screens.BusinessDocumentation} name='BusinessDocumentation' />
            <AuthStackNav.Screen component={screens.ShopDetails} name='ShopDetails' />
            <AuthStackNav.Screen component={screens.FinalizingDetails} name='FinalizingDetails' />
            <AuthStackNav.Screen component={screens.MapPicker} name='MapPicker' />
            <AuthStackNav.Screen component={screens.BusinessAddress} name='BusinessAddress' />
            <AuthStackNav.Screen component={screens.StoreFrontPhoto} name='StoreFrontPhoto' />
            <AuthStackNav.Screen component={screens.LegalDocumentScreen} name='LegalDocumentScreen' />
            <AuthStackNav.Screen component={screens.HelpCenterScreen} name='HelpCenterScreen' />
            <AuthStackNav.Screen component={screens.RequestCallSupportScreen} name='RequestCallSupportScreen' />
            <AuthStackNav.Screen component={screens.HelpFaqScreen} name='HelpFaqScreen' />
            <AuthStackNav.Screen component={screens.HelpVideoTutorialsScreen} name='HelpVideoTutorialsScreen' />
            <AuthStackNav.Screen component={screens.HelpArticlesListScreen} name='HelpArticlesListScreen' />
            <AuthStackNav.Screen component={screens.HelpArticleDetailScreen} name='HelpArticleDetailScreen' />
        </AuthStackNav.Navigator>
    )
};

const styles = StyleSheet.create({
    container: {
        backgroundColor: colors.white
    }
});
