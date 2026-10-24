import AsyncStorage from '@react-native-async-storage/async-storage';

const NOTIFICATION_PREFS_KEY = 'merchant_notification_prefs_v1';

export type NotificationPreferences = {
  enabled: boolean;
};

const defaultPreferences: NotificationPreferences = {
  enabled: true,
};

export const loadNotificationPreferences = async (): Promise<NotificationPreferences> => {
  try {
    const raw = await AsyncStorage.getItem(NOTIFICATION_PREFS_KEY);
    if (!raw) return defaultPreferences;
    const parsed = JSON.parse(raw);
    return {
      enabled: parsed?.enabled !== false,
    };
  } catch {
    return defaultPreferences;
  }
};

export const saveNotificationPreferences = async (prefs: NotificationPreferences) => {
  await AsyncStorage.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(prefs));
};
