import React, { useEffect, useRef } from 'react';
import { CommonActions, useNavigation } from '@react-navigation/native';
import SplashScreenView from './SplashScreenView';
import { useAppContext } from '../../../context/AppContext';

const MIN_SPLASH_MS = 2500;

const Splash = () => {
  const navigation = useNavigation<any>();
  const { authToken, isHydrated } = useAppContext();
  const mountTimeRef = useRef(Date.now());
  const hasNavigatedRef = useRef(false);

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

      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: authToken ? 'MainStack' : 'AuthFlow' }],
        }),
      );
    }, remaining);

    return () => clearTimeout(timer);
  }, [authToken, isHydrated, navigation]);

  return <SplashScreenView />;
};

export default Splash;
