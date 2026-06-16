import React from 'react';
import { ActivityIndicator, BackHandler, StatusBar, View } from 'react-native';
import { NavigationContainer, createNavigationContainerRef, StackActions } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { AuthStack } from './AuthStack';
import { MainStack } from './MainStack';
import { useAppContext } from '../context/AppContext';
import { colors } from '../helpers/styles';
import { appAlert } from '../services/dialogService';


export const navigationRef = createNavigationContainerRef();

// Flag to track if we're in MainStack
let isInMainStack = false;

const exitApp = () => {
	BackHandler.exitApp();
};

const handleBackButtonClick = () => {
	// Don't handle back press if we're in MainStack
	// (MainStack now handles its own back button logic)
	if (isInMainStack) {
		return false;
	}

	// Only handle for AuthStack when can't go back
	if (!navigationRef.canGoBack()) {
		appAlert('Hold on!', 'Are you sure you want to exit the application?', [
			{
				text: 'Cancel',
				onPress: () => console.log('cancel')
			},
			{
				text: 'Yes',
				onPress: () => exitApp()
			}
		]);
	}
	return !navigationRef.canGoBack();
};

export function navigate(name: string, params?: any) {
	if (navigationRef.isReady()) {
		// @ts-ignore: Type issues with navigation params
		navigationRef.dispatch(StackActions.replace(name, params));
	}
}

export function replace(name: string, params?: any) {
	if (navigationRef.isReady()) {
		// @ts-ignore: Type issues with navigation params
		navigationRef.dispatch(StackActions.replace(name, params));
	}
}

export function goBack() {
	if (navigationRef.isReady()) {
		try {
			if (navigationRef.canGoBack()) {
				navigationRef.goBack();
			} else {
				handleBackButtonClick();
			}
		} catch (error) {
			console.log(error);
		}
	}
}

const RootStackNav = createStackNavigator();

export const AppNavigation = () => {
	const { authToken, isHydrated } = useAppContext();

	if (!isHydrated) {
		return (
			<SafeAreaProvider initialMetrics={initialWindowMetrics}>
				<StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />
				<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white }}>
					<ActivityIndicator size="large" color={colors.orange} />
				</View>
			</SafeAreaProvider>
		);
	}

	return (
		<SafeAreaProvider initialMetrics={initialWindowMetrics}>
			<StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />
			<NavigationContainer ref={navigationRef}>
				<RootStackNav.Navigator
					screenOptions={{
						headerShown: false
					}}
					initialRouteName={authToken ? 'MainStack' : 'AuthFlow'}
				>
					<RootStackNav.Screen component={AuthStack} name={'AuthFlow'} />
					<RootStackNav.Screen component={MainStack} name={'MainStack'} />
				</RootStackNav.Navigator>
			</NavigationContainer>
		</SafeAreaProvider>
	);
};
