import messaging, { FirebaseMessagingTypes } from '@react-native-firebase/messaging';
import notifee, { AndroidImportance } from '@notifee/react-native';
import { PermissionsAndroid, Platform } from 'react-native';
import { saveMerchantFcmTokenRequest } from './merchantNotificationApi';
import { loadNotificationPreferences } from '../helpers/notificationPreferences';

const ANDROID_CHANNEL_ID = 'merchant_notifications';

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android' && Platform.Version >= 33) {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
    if (result !== PermissionsAndroid.RESULTS.GRANTED) {
      return false;
    }
  }

  const authStatus = await messaging().requestPermission();
  return (
    authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
    authStatus === messaging.AuthorizationStatus.PROVISIONAL
  );
}

export async function getDeviceFcmToken(): Promise<string | null> {
  try {
    if (Platform.OS === 'ios') {
      await messaging().registerDeviceForRemoteMessages();
    }
    const token = await messaging().getToken();
    return token || null;
  } catch {
    return null;
  }
}

export async function syncFcmTokenWithServer(authToken: string): Promise<boolean> {
  const prefs = await loadNotificationPreferences();
  if (!prefs.enabled) {
    return false;
  }

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) {
    return false;
  }

  const fcmToken = await getDeviceFcmToken();
  if (!fcmToken) {
    return false;
  }

  await saveMerchantFcmTokenRequest(authToken, fcmToken);
  return true;
}

async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return ANDROID_CHANNEL_ID;
  return notifee.createChannel({
    id: ANDROID_CHANNEL_ID,
    name: 'Merchant Notifications',
    importance: AndroidImportance.HIGH,
  });
}

export async function displayPushNotification(remoteMessage: FirebaseMessagingTypes.RemoteMessage) {
  const channelId = await ensureAndroidChannel();
  const title = remoteMessage.notification?.title || remoteMessage.data?.title || 'NearEt Merchant';
  const body = remoteMessage.notification?.body || remoteMessage.data?.body || 'You have a new notification';

  await notifee.displayNotification({
    title: String(title),
    body: String(body),
    data: remoteMessage.data,
    android: {
      channelId,
      pressAction: { id: 'default' },
      smallIcon: 'ic_launcher',
    },
    ios: {
      foregroundPresentationOptions: {
        badge: true,
        sound: true,
        banner: true,
        list: true,
      },
    },
  });
}

export function setupForegroundNotificationHandler() {
  return messaging().onMessage(async (remoteMessage) => {
    await displayPushNotification(remoteMessage);
  });
}

export function setupNotificationOpenedHandlers(
  onOpen?: (remoteMessage: FirebaseMessagingTypes.RemoteMessage) => void,
) {
  const unsubscribeOpened = messaging().onNotificationOpenedApp((remoteMessage) => {
    if (remoteMessage && onOpen) {
      onOpen(remoteMessage);
    }
  });

  messaging()
    .getInitialNotification()
    .then((remoteMessage) => {
      if (remoteMessage && onOpen) {
        onOpen(remoteMessage);
      }
    })
    .catch(() => {
      // Ignore cold-start notification lookup failures.
    });

  return unsubscribeOpened;
}

export function setupTokenRefreshHandler(onTokenRefresh: (token: string) => void) {
  return messaging().onTokenRefresh(onTokenRefresh);
}
