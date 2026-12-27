import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import {
  loadNotificationPreferences,
  saveNotificationPreferences,
} from '../../../../helpers/notificationPreferences';
import {
  requestNotificationPermission,
  syncFcmTokenWithServer,
} from '../../../../services/pushNotificationService';
import { appAlert } from '../../../../services/dialogService';

const NotificationSettingsScreen = () => {
  const { authToken } = useAppContext();
  const [enabled, setEnabled] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    loadNotificationPreferences()
      .then((prefs) => setEnabled(prefs.enabled))
      .finally(() => setIsLoading(false));
  }, []);

  const handleToggle = useCallback(
    async (nextValue: boolean) => {
      if (isSaving) return;

      if (!authToken) {
        appAlert('Session expired', 'Please login again to manage notifications.');
        return;
      }

      try {
        setIsSaving(true);

        if (nextValue) {
          const granted = await requestNotificationPermission();
          if (!granted) {
            appAlert(
              'Permission required',
              'Please allow notifications in your device settings to receive alerts.',
            );
            return;
          }

          const synced = await syncFcmTokenWithServer(authToken);
          if (!synced) {
            appAlert('Notification setup failed', 'Unable to register this device for notifications right now.');
            return;
          }
        }

        await saveNotificationPreferences({ enabled: nextValue });
        setEnabled(nextValue);
      } catch (error: any) {
        appAlert('Notification settings', error?.message || 'Unable to update notification settings.');
      } finally {
        setIsSaving(false);
      }
    },
    [authToken, isSaving],
  );

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Notification Settings" subtitle="Manage push alerts for your merchant account" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <View style={styles.content}>
          <View style={styles.card}>
            <View style={styles.row}>
              <View style={styles.iconWrap}>
                <MaterialCommunityIcons name="bell-ring-outline" size={22} color={colors.primaryDark} />
              </View>
              <View style={styles.body}>
                <Text style={styles.title}>Push notifications</Text>
                <Text style={styles.subtitle}>
                  Receive alerts when the app is open, in background, or closed.
                </Text>
              </View>
              {isSaving ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Switch
                  value={enabled}
                  onValueChange={handleToggle}
                  trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                  thumbColor={enabled ? colors.primary : '#F8FAFC'}
                />
              )}
            </View>
          </View>

          <View style={styles.infoCard}>
            <MaterialCommunityIcons name="information-outline" size={18} color="#64748B" />
            <Text style={styles.infoText}>
              When notifications are enabled, your device token is saved securely so NearEt Merchant can send you
              merchant updates.
            </Text>
          </View>
        </View>
      )}
    </ScreenSafeArea>
  );
};

export default NotificationSettingsScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 14,
    gap: 12,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 17,
    fontWeight: '500',
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
    fontWeight: '500',
  },
});
