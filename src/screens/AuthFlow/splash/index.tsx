import React, { useEffect, useRef } from 'react';
import { CommonActions, useNavigation } from '@react-navigation/native';
import { PermissionsAndroid, Platform } from 'react-native';
import SplashScreenView from './SplashScreenView';
import { useAppContext } from '../../../context/AppContext';

const MIN_SPLASH_MS = 2500;

const Splash = () => {
  const navigation = useNavigation<any>();
  const { authToken, isHydrated, accountAccess, clearSession } = useAppContext();
  const mountTimeRef = useRef(Date.now());
  const hasNavigatedRef = useRef(false);

  useEffect(() => {
    const requestBasicPermissions = async () => {
      if (Platform.OS !== 'android') {
        return;
      }

      const permissions: Parameters<typeof PermissionsAndroid.requestMultiple>[0] = [
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        PermissionsAndroid.PERMISSIONS.CAMERA,
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      ];

      if (Platform.Version >= 33) {
        permissions.push(
          PermissionsAndroid.PERMISSIONS.READ_MEDIA_IMAGES,
          PermissionsAndroid.PERMISSIONS.READ_MEDIA_VIDEO,
          PermissionsAndroid.PERMISSIONS.READ_MEDIA_AUDIO,
        );
      } else {
        permissions.push(
          PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE,
          PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
        );
      }

      await PermissionsAndroid.requestMultiple(permissions);
    };

    requestBasicPermissions();
  }, []);

  useEffect(() => {
    if (!isHydrated || hasNavigatedRef.current) {
      return;
    }

    const elapsed = Date.now() - mountTimeRef.current;
    const remaining = Math.max(0, MIN_SPLASH_MS - elapsed);

    const timer = setTimeout(async () => {
      if (hasNavigatedRef.current) {
        return;
      }
      hasNavigatedRef.current = true;

      const inactiveCompletedSession =
        Boolean(authToken) && !accountAccess.isActive && accountAccess.isSetupComplete;
      if (inactiveCompletedSession) {
        await clearSession();
        navigation.dispatch(
          CommonActions.reset({
            index: 0,
            routes: [{ name: 'AuthFlow' }],
          }),
        );
        return;
      }

      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: authToken ? 'MainStack' : 'AuthFlow' }],
        }),
      );
    }, remaining);

    return () => clearTimeout(timer);
  }, [accountAccess.isActive, accountAccess.isSetupComplete, authToken, clearSession, isHydrated, navigation]);

  return <SplashScreenView />;
};

export default Splash;
