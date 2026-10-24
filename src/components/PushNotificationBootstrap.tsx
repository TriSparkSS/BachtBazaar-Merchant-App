import React, { useEffect } from 'react';
import { useAppContext } from '../context/AppContext';
import {
  setupForegroundNotificationHandler,
  setupNotificationOpenedHandlers,
  setupTokenRefreshHandler,
  syncFcmTokenWithServer,
} from '../services/pushNotificationService';
import { loadNotificationPreferences } from '../helpers/notificationPreferences';
import { saveMerchantFcmTokenRequest } from '../services/merchantNotificationApi';

const PushNotificationBootstrap = () => {
  const { authToken, isHydrated } = useAppContext();

  useEffect(() => {
    const unsubscribeForeground = setupForegroundNotificationHandler();
    const unsubscribeOpened = setupNotificationOpenedHandlers();
    const unsubscribeTokenRefresh = setupTokenRefreshHandler(async (fcmToken) => {
      if (!authToken) return;
      const prefs = await loadNotificationPreferences();
      if (!prefs.enabled) return;
      try {
        await saveMerchantFcmTokenRequest(authToken, fcmToken);
      } catch {
        // Keep app usable if token sync fails silently.
      }
    });

    return () => {
      unsubscribeForeground();
      unsubscribeOpened();
      unsubscribeTokenRefresh();
    };
  }, [authToken]);

  useEffect(() => {
    if (!isHydrated || !authToken) {
      return;
    }

    syncFcmTokenWithServer(authToken).catch(() => {
      // Token sync should not block app startup.
    });
  }, [authToken, isHydrated]);

  return null;
};

export default PushNotificationBootstrap;
