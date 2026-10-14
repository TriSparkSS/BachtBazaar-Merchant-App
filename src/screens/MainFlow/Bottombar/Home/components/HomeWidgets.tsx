import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../../../../../helpers/styles';
import { useAppContext } from '../../../../../context/AppContext';
import { navigateMainScreen } from '../../../../../navigation';
import {
  fetchMerchantNotificationsRequest,
  MerchantNotification,
} from '../../../../../services/merchantNotificationApi';
import { formatRelativeTime } from '../../../../../helpers/milestoneUtils';

const getNotificationVisual = (type?: string) => {
  const normalized = String(type || '').toUpperCase();
  if (normalized.includes('REDEEM')) {
    return { icon: 'ticket-percent-outline', color: '#2563EB', bgColor: '#EFF6FF' };
  }
  if (normalized.includes('CLAIM')) {
    return { icon: 'hand-back-right-outline', color: '#7C3AED', bgColor: '#F5F3FF' };
  }
  if (normalized.includes('MILESTONE') || normalized.includes('GOAL')) {
    return { icon: 'account-star-outline', color: '#B45309', bgColor: '#FFFBEB' };
  }
  return { icon: 'bell-outline', color: colors.primary, bgColor: '#EFF6FF' };
};

const HomeWidgets = () => {
  const { authToken } = useAppContext();
  const [notifications, setNotifications] = useState<MerchantNotification[]>([]);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);

  const openNotifications = useCallback(() => {
    navigateMainScreen('MerchantNotificationsScreen');
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!authToken) {
      setNotifications([]);
      return;
    }

    try {
      setIsLoadingNotifications(true);
      const response = await fetchMerchantNotificationsRequest(authToken);
      setNotifications((response.data || []).slice(0, 3));
    } catch {
      setNotifications([]);
    } finally {
      setIsLoadingNotifications(false);
    }
  }, [authToken]);

  useFocusEffect(
    useCallback(() => {
      loadNotifications();
    }, [loadNotifications]),
  );

  const customers = [
    { initial: 'R', color: '#10B981' },
    { initial: 'P', color: '#3B82F6' },
    { initial: 'A', color: '#2563EB' },
    { initial: 'N', color: '#8B5CF6' },
    { initial: 'V', color: '#EF4444' },
  ];

  const trending = [
    { name: 'Tea Junction', offer: 'Buy 1 Get 1 Free', distance: '150m away' },
    { name: 'Lucky Sweets', offer: '10% Off All Items', distance: '300m away' },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.headerLeft}>
            <MaterialCommunityIcons name="bell-outline" size={17} color={colors.primary} />
            <Text style={styles.cardTitle}>Recent Notifications</Text>
          </View>
          <TouchableOpacity onPress={openNotifications} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {isLoadingNotifications ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.primary} />
          </View>
        ) : notifications.length === 0 ? (
          <TouchableOpacity onPress={openNotifications} activeOpacity={0.85}>
            <Text style={styles.emptyNotifText}>No recent notifications · Tap to open</Text>
          </TouchableOpacity>
        ) : (
          notifications.map((notif) => {
            const visual = getNotificationVisual(notif.type);
            return (
              <TouchableOpacity
                key={notif._id}
                style={styles.notifItem}
                activeOpacity={0.85}
                onPress={openNotifications}
              >
                <View style={[styles.notifIcon, { backgroundColor: visual.bgColor }]}>
                  <MaterialCommunityIcons name={visual.icon as any} size={17} color={visual.color} />
                </View>
                <View style={styles.notifBody}>
                  <Text style={styles.notifTitle} numberOfLines={2}>
                    {notif.title}
                  </Text>
                  <Text style={styles.notifTime}>{formatRelativeTime(notif.createdAt)}</Text>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </View>

      <View style={[styles.card, { marginTop: 12 }]}>
        <View style={styles.cardHeader}>
          <View style={styles.headerLeft}>
            <MaterialCommunityIcons name="refresh" size={17} color={colors.primary} />
            <Text style={styles.cardTitle}>Repeat Customers Today</Text>
          </View>
        </View>
        <Text style={styles.subtitle}>5 customers visited again today</Text>
        <View style={styles.avatarRow}>
          {customers.map((cust, idx) => (
            <View key={idx} style={[styles.avatar, { backgroundColor: cust.color }]}>
              <Text style={styles.avatarText}>{cust.initial}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.card, { marginTop: 12 }]}>
        <View style={styles.cardHeader}>
          <View style={styles.headerLeft}>
            <MaterialCommunityIcons name="map-marker-outline" size={17} color={colors.primary} />
            <Text style={styles.cardTitle}>Nearby Trending Offers</Text>
          </View>
        </View>

        {trending.map((item, idx) => (
          <View key={idx} style={styles.trendingItem}>
            <Text style={styles.trendingName}>{item.name}</Text>
            <Text style={styles.trendingOffer}>{item.offer}</Text>
            <View style={styles.distanceRow}>
              <Feather name="map-pin" size={11} color="#EF4444" />
              <Text style={styles.distanceText}>{item.distance}</Text>
            </View>
            {idx < trending.length - 1 && <View style={styles.trendingDivider} />}
          </View>
        ))}

        <TouchableOpacity style={styles.exploreBtn}>
          <Text style={styles.exploreBtnText}>Explore More </Text>
          <Feather name="arrow-right" size={12} color="#3B82F6" />
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default HomeWidgets;

const styles = StyleSheet.create({
  container: {
    marginTop: 12,
    marginBottom: 24,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#1B202D',
  },
  viewAllText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#3B82F6',
  },
  loadingWrap: {
    paddingVertical: 16,
    alignItems: 'center',
  },
  emptyNotifText: {
    fontSize: 12,
    color: colors.lightGray,
    paddingBottom: 4,
  },
  notifItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    gap: 12,
  },
  notifIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBody: {
    flex: 1,
  },
  notifTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1B202D',
    marginBottom: 3,
  },
  notifTime: {
    fontSize: 10,
    color: colors.lightGray,
  },
  subtitle: {
    fontSize: 11,
    color: colors.lightGray,
    marginBottom: 12,
  },
  avatarRow: {
    flexDirection: 'row',
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  avatarText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  trendingItem: {
    marginBottom: 12,
  },
  trendingName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#1B202D',
    marginBottom: 3,
  },
  trendingOffer: {
    fontSize: 11,
    color: '#3B82F6',
    fontWeight: '600',
    marginBottom: 5,
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  distanceText: {
    fontSize: 10,
    color: colors.lightGray,
    fontWeight: '500',
  },
  trendingDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 12,
  },
  exploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    gap: 5,
  },
  exploreBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#3B82F6',
  },
});
