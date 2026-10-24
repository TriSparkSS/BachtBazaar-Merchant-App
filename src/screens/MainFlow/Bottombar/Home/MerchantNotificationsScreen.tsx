import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  fetchMerchantNotificationsRequest,
  MerchantNotification,
} from '../../../../services/merchantNotificationApi';
import { formatRelativeTime } from '../../../../helpers/milestoneUtils';

const getNotificationVisual = (type?: string) => {
  const normalized = String(type || '').toUpperCase();
  if (normalized.includes('REDEEM')) {
    return { icon: 'ticket-percent-outline', color: '#2563EB', bg: '#EFF6FF' };
  }
  if (normalized.includes('CLAIM')) {
    return { icon: 'hand-back-right-outline', color: '#7C3AED', bg: '#F5F3FF' };
  }
  if (normalized.includes('MILESTONE') || normalized.includes('GOAL')) {
    return { icon: 'account-star-outline', color: '#B45309', bg: '#FFFBEB' };
  }
  if (normalized.includes('FOOTFALL') || normalized.includes('VISIT')) {
    return { icon: 'storefront-outline', color: '#0D9488', bg: '#ECFDF5' };
  }
  return { icon: 'bell-outline', color: colors.primary, bg: '#EFF6FF' };
};

const MerchantNotificationsScreen = () => {
  const { authToken } = useAppContext();
  const [notifications, setNotifications] = useState<MerchantNotification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadNotifications = useCallback(
    async (silent = false) => {
      if (!authToken) {
        setNotifications([]);
        setIsLoading(false);
        return;
      }

      try {
        if (!silent) setIsLoading(true);
        const response = await fetchMerchantNotificationsRequest(authToken);
        setNotifications(response.data || []);
      } catch (error: any) {
        if (!silent) {
          appAlert('Notifications unavailable', error?.message || 'Unable to load notifications.');
        }
        setNotifications([]);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [authToken],
  );

  useFocusEffect(
    useCallback(() => {
      loadNotifications(true);
    }, [loadNotifications]),
  );

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Notifications" subtitle="Recent activity from your store" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                loadNotifications(true);
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="bell-off-outline" size={34} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No notifications yet</Text>
              <Text style={styles.emptySub}>
                Customer actions like claims, redeems, and goal updates will appear here.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const visual = getNotificationVisual(item.type);
            return (
              <View style={[styles.card, !item.isRead && styles.cardUnread]}>
                <View style={[styles.iconWrap, { backgroundColor: visual.bg }]}>
                  <MaterialCommunityIcons name={visual.icon as any} size={18} color={visual.color} />
                </View>
                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  {item.message && item.message !== item.title ? (
                    <Text style={styles.cardMessage}>{item.message}</Text>
                  ) : null}
                  <Text style={styles.cardTime}>{formatRelativeTime(item.createdAt)}</Text>
                </View>
              </View>
            );
          }}
        />
      )}
    </ScreenSafeArea>
  );
};

export default MerchantNotificationsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 14, paddingBottom: 24, gap: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  cardUnread: {
    borderColor: '#BFDBFE',
    backgroundColor: '#F8FBFF',
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A', lineHeight: 18 },
  cardMessage: { fontSize: 12, color: '#64748B', lineHeight: 17 },
  cardTime: { fontSize: 11, color: '#94A3B8', fontWeight: '600' },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: '#334155' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19 },
});
