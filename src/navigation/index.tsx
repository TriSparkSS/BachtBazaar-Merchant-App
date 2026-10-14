import React from 'react';
import { BackHandler, StatusBar } from 'react-native';
import { NavigationContainer, StackActions } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { AuthStack } from './AuthStack';
import { MainStack } from './MainStack';
import Splash from '../screens/AuthFlow/splash';
import { appAlert } from '../services/dialogService';
import { AuthNavigationSync } from './authNavigationSync';
import { navigationRef } from './navigationRef';

export { navigationRef };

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

/** Navigate to a screen registered on MainStack (works from Home tab / BottomStack). */
export function navigateMainScreen(name: string, params?: Record<string, unknown>) {
	if (!navigationRef.isReady()) {
		return false;
	}
	navigationRef.navigate('MainStack' as never, {
		screen: name,
		params,
	} as never);
	return true;
}

const RootStackNav = createStackNavigator();

export const AppNavigation = () => {
	return (
		<SafeAreaProvider initialMetrics={initialWindowMetrics}>
			<StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />
			<NavigationContainer ref={navigationRef}>
				<AuthNavigationSync />
				<RootStackNav.Navigator
					screenOptions={{
						headerShown: false
					}}
					initialRouteName="Splash"
				>
					<RootStackNav.Screen component={Splash} name="Splash" />
					<RootStackNav.Screen component={AuthStack} name={'AuthFlow'} />
					<RootStackNav.Screen component={MainStack} name={'MainStack'} />
				</RootStackNav.Navigator>
			</NavigationContainer>
		</SafeAreaProvider>
	);
};
