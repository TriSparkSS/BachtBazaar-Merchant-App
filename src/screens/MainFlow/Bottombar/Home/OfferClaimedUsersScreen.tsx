import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import {
  fetchOfferAnalyticsRequest,
  OfferUserActivity,
} from '../../../../services/merchantApi';

type ActivityTabKey = 'claimed' | 'redeem' | 'click' | 'footfall';

const ACTIVITY_TABS: Array<{ key: ActivityTabKey; label: string; icon: string }> = [
  { key: 'claimed', label: 'Claimed', icon: 'account-check-outline' },
  { key: 'redeem', label: 'Redeem', icon: 'ticket-confirmation-outline' },
  { key: 'click', label: 'Click', icon: 'cursor-default-click-outline' },
  { key: 'footfall', label: 'Footfall', icon: 'store-check-outline' },
];

const EMPTY_COPY: Record<ActivityTabKey, { title: string; subtitle: string }> = {
  claimed: {
    title: 'No claimed customers yet',
    subtitle: 'Customers who claim this offer will appear here.',
  },
  redeem: {
    title: 'No redemptions yet',
    subtitle: 'Customers who redeem this offer will appear here.',
  },
  click: {
    title: 'No clicks yet',
    subtitle: 'Customers who click this offer will appear here.',
  },
  footfall: {
    title: 'No footfall visits yet',
    subtitle: 'Customers who visit your store for this offer will appear here.',
  },
};

const formatDateTimeLabel = (value?: string | null) => {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const resolveProfileImageUri = (value: any): string | null => {
  if (!value) return null;
  if (typeof value === 'string') {
    if (value.startsWith('http') || value.startsWith('data:')) return value;
    return null;
  }
  if (typeof value?.img?.data === 'string' && value.img.data.length > 0) {
    const mime = value?.contentType || 'image/jpeg';
    return `data:${mime};base64,${value.img.data}`;
  }
  if (typeof value?.data === 'string' && value.data.length > 0) {
    const mime = value?.contentType || 'image/jpeg';
    return `data:${mime};base64,${value.data}`;
  }
  if (typeof value?.uri === 'string') return value.uri;
  if (typeof value?.url === 'string') return value.url;
  return null;
};

const resolveUserProfile = (entry: OfferUserActivity) => {
  const profile = entry.user;
  if (!profile || typeof profile === 'string') {
    return {
      id: typeof profile === 'string' ? profile : '',
      name: typeof profile === 'string' ? profile : 'Customer',
      phone: '',
      avatarUri: null as string | null,
    };
  }

  return {
    id: profile._id || '',
    name: profile.name?.trim() || 'Customer',
    phone: profile.phone?.trim() || '',
    avatarUri: resolveProfileImageUri(profile.profileImage),
  };
};

const matchesActivityTab = (entry: OfferUserActivity, tab: ActivityTabKey) => {
  if (tab === 'claimed') return Boolean(entry.hasClaimed);
  if (tab === 'redeem') return Boolean(entry.hasRedeemed);
  if (tab === 'click') return Boolean(entry.hasClicked);
  return Boolean(entry.hasVisitedFootfall);
};

const resolveActivityMeta = (entry: OfferUserActivity, tab: ActivityTabKey) => {
  if (tab === 'claimed') return { label: 'Claimed', value: entry.claimedAt };
  if (tab === 'redeem') return { label: 'Redeemed', value: entry.redeemedAt };
  if (tab === 'click') return { label: 'Clicked', value: entry.clickedAt };
  return { label: 'Visited', value: entry.visitedAt };
};

const UserActivityRow = ({
  entry,
  tab,
  isLast,
}: {
  entry: OfferUserActivity;
  tab: ActivityTabKey;
  isLast: boolean;
}) => {
  const profile = resolveUserProfile(entry);
  const meta = resolveActivityMeta(entry, tab);

  return (
    <View style={[styles.userRow, !isLast && styles.userRowDivider]}>
      {profile.avatarUri ? (
        <Image source={{ uri: profile.avatarUri }} style={styles.avatar} />
      ) : (
        <View style={styles.avatarPlaceholder}>
          <MaterialCommunityIcons name="account" size={22} color="#64748B" />
        </View>
      )}

      <View style={styles.userBody}>
        <Text style={styles.userName}>{profile.name}</Text>
        {profile.phone ? <Text style={styles.userPhone}>{profile.phone}</Text> : null}
        <Text style={styles.userMeta}>
          {meta.label}: {formatDateTimeLabel(meta.value)}
        </Text>
      </View>
    </View>
  );
};

const OfferClaimedUsersScreen = () => {
  const route = useRoute<any>();
  const offerId = route?.params?.offerId as string | undefined;
  const offerTitle = route?.params?.offerTitle as string | undefined;
  const { authToken } = useAppContext();
  const [userActivity, setUserActivity] = useState<OfferUserActivity[]>([]);
  const [activeTab, setActiveTab] = useState<ActivityTabKey>('claimed');
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadUsers = useCallback(
    async (refresh = false) => {
      if (!authToken || !offerId) {
        setUserActivity([]);
        return;
      }

      try {
        if (refresh) {
          setIsRefreshing(true);
        } else {
          setIsLoading(true);
        }
        const response = await fetchOfferAnalyticsRequest(authToken, offerId);
        setUserActivity(response.userActivity || []);
      } catch {
        setUserActivity([]);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [authToken, offerId],
  );

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const tabCounts = useMemo(
    () => ({
      claimed: userActivity.filter((entry) => matchesActivityTab(entry, 'claimed')).length,
      redeem: userActivity.filter((entry) => matchesActivityTab(entry, 'redeem')).length,
      click: userActivity.filter((entry) => matchesActivityTab(entry, 'click')).length,
      footfall: userActivity.filter((entry) => matchesActivityTab(entry, 'footfall')).length,
    }),
    [userActivity],
  );

  const filteredUsers = useMemo(
    () => userActivity.filter((entry) => matchesActivityTab(entry, activeTab)),
    [userActivity, activeTab],
  );

  if (!offerId) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="Offer Customers" />
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Offer not found.</Text>
        </View>
      </ScreenSafeArea>
    );
  }

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Offer Customers" />

      {offerTitle ? (
        <View style={styles.offerBanner}>
          <MaterialCommunityIcons name="ticket-confirmation-outline" size={18} color={colors.primaryDark} />
          <Text style={styles.offerBannerText} numberOfLines={2}>
            {offerTitle}
          </Text>
        </View>
      ) : null}

      <View style={styles.tabsWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {ACTIVITY_TABS.map((tab) => {
            const active = activeTab === tab.key;
            const count = tabCounts[tab.key];
            return (
              <TouchableOpacity
                key={tab.key}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
                activeOpacity={0.85}
                onPress={() => setActiveTab(tab.key)}
              >
                <MaterialCommunityIcons
                  name={tab.icon as any}
                  size={14}
                  color={active ? colors.primaryDark : '#64748B'}
                />
                <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>{tab.label}</Text>
                <View style={[styles.tabCountBadge, active && styles.tabCountBadgeActive]}>
                  <Text style={[styles.tabCountText, active && styles.tabCountTextActive]}>{count}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredUsers}
          keyExtractor={(item, index) => {
            const profile = resolveUserProfile(item);
            return profile.id || `${activeTab}-${index}`;
          }}
          style={styles.list}
          contentContainerStyle={filteredUsers.length === 0 ? styles.emptyList : styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={() => loadUsers(true)} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="account-off-outline" size={36} color="#94A3B8" />
              <Text style={styles.emptyTitle}>{EMPTY_COPY[activeTab].title}</Text>
              <Text style={styles.emptySubtitle}>{EMPTY_COPY[activeTab].subtitle}</Text>
            </View>
          }
          extraData={activeTab}
          renderItem={({ item, index }) => (
            <UserActivityRow entry={item} tab={activeTab} isLast={index === filteredUsers.length - 1} />
          )}
        />
      )}
    </ScreenSafeArea>
  );
};

export default OfferClaimedUsersScreen;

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
  emptyText: {
    color: '#64748B',
    fontSize: 14,
    fontWeight: '600',
  },
  offerBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginTop: 4,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  offerBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#1E3A8A',
  },
  tabsWrap: {
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabBtnActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  tabBtnTextActive: {
    color: colors.primaryDark,
  },
  tabCountBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
  },
  tabCountBadgeActive: {
    backgroundColor: colors.primary,
  },
  tabCountText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },
  tabCountTextActive: {
    color: '#fff',
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 24,
    paddingTop: 4,
  },
  emptyList: {
    flexGrow: 1,
    paddingHorizontal: 14,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 48,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
    backgroundColor: '#fff',
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: '#E2E8F0',
  },
  userRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E2E8F0',
  },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userBody: {
    flex: 1,
    gap: 2,
  },
  userName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  userPhone: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '600',
  },
  userMeta: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },
});
