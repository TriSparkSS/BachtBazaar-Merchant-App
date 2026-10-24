import React, { useEffect, useRef } from 'react';
import { CommonActions } from '@react-navigation/native';
import { useAppContext } from '../context/AppContext';
import { navigationRef } from './navigationRef';

const getRootRouteName = (): string | null => {
  const state = navigationRef.getState();
  if (!state?.routes?.length) {
    return null;
  }
  return state.routes[state.index ?? 0]?.name ?? null;
};

export const resetNavigationToAuthFlow = (): boolean => {
  if (!navigationRef.isReady()) {
    return false;
  }
  navigationRef.dispatch(
    CommonActions.reset({
      index: 0,
      routes: [{ name: 'AuthFlow' }],
    }),
  );
  return true;
};

/** When session is cleared while MainStack is visible, always return to login. */
export const AuthNavigationSync = () => {
  const { authToken, isHydrated } = useAppContext();
  const hadSessionRef = useRef(false);
  const bootstrappedRef = useRef(false);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    if (!bootstrappedRef.current) {
      bootstrappedRef.current = true;
      hadSessionRef.current = Boolean(authToken);
      return;
    }

    const hadSession = hadSessionRef.current;
    hadSessionRef.current = Boolean(authToken);

    if (!hadSession || authToken) {
      return;
    }

    const sendToLogin = () => {
      if (!navigationRef.isReady()) {
        return;
      }
      if (getRootRouteName() === 'MainStack') {
        resetNavigationToAuthFlow();
      }
    };

    sendToLogin();
    const frame = requestAnimationFrame(sendToLogin);
    return () => cancelAnimationFrame(frame);
  }, [authToken, isHydrated]);

  return null;
};
