import appCheck from '@react-native-firebase/app-check';
import Config from 'react-native-config';

let initialized = false;

export const initFirebaseAppCheck = async (): Promise<void> => {
if (initialized) return;

  try {
    const provider = appCheck().newReactNativeFirebaseAppCheckProvider();

    provider.configure({
      android: {
        provider: __DEV__ ? 'debug' : 'playIntegrity',
        debugToken: __DEV__
          ? Config.FIREBASE_APP_CHECK_ANDROID_DEBUG_TOKEN
          : undefined,
      },
      apple: {
        provider: __DEV__ ? 'debug' : 'appAttestWithDeviceCheckFallback',
        debugToken: __DEV__
          ? Config.FIREBASE_APP_CHECK_IOS_DEBUG_TOKEN
          : undefined,
      },
    });

    await appCheck().initializeAppCheck({
      provider,
      isTokenAutoRefreshEnabled: true,
    });

    initialized = true;
    console.log('[AppCheck] initialized successfully');
  } catch (error) {
    console.log('[AppCheck] initialization failed:', error);
  }
};