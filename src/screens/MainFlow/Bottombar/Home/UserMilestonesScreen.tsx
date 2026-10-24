import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  fetchCreatedMerchantMilestonesRequest,
  MilestoneMetrics,
  UserMilestone,
} from '../../../../services/milestoneApi';
import {
  formatMilestoneDate,
  getMilestoneActionLabel,
  getMilestoneDaysLeft,
  getMilestoneProgressPercent,
  getMilestoneStatusStyle,
} from '../../../../helpers/milestoneUtils';

type StatusFilter = 'ALL' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED';

const STATUS_FILTERS: Array<{ id: StatusFilter; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'IN_PROGRESS', label: 'Active' },
  { id: 'COMPLETED', label: 'Done' },
  { id: 'CANCELLED', label: 'Cancelled' },
  { id: 'EXPIRED', label: 'Expired' },
];

const MetricsRow = ({ metrics }: { metrics: MilestoneMetrics }) => (
  <View style={styles.metricsRow}>
    <View style={styles.metricChip}>
      <Text style={styles.metricValue}>{metrics.total}</Text>
      <Text style={styles.metricLabel}>Total</Text>
    </View>
    <View style={styles.metricChip}>
      <Text style={styles.metricValue}>{metrics.inProgress}</Text>
      <Text style={styles.metricLabel}>Active</Text>
    </View>
    <View style={styles.metricChip}>
      <Text style={styles.metricValue}>{metrics.completed + metrics.claimed}</Text>
      <Text style={styles.metricLabel}>Done</Text>
    </View>
    <View style={styles.metricChip}>
      <Text style={styles.metricValue}>{metrics.cancelled}</Text>
      <Text style={styles.metricLabel}>Cancelled</Text>
    </View>
  </View>
);

const MilestoneCard = ({
  item,
  onPress,
}: {
  item: UserMilestone;
  onPress: () => void;
}) => {
  const statusStyle = getMilestoneStatusStyle(item.status);
  const progress = getMilestoneProgressPercent(item);
  const daysLeft = getMilestoneDaysLeft(item.expiresAt);

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.9} onPress={onPress}>
      <View style={styles.cardTop}>
        <View style={styles.cardTitleWrap}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.cardSub}>
            {getMilestoneActionLabel(item.actionType)} · {item.currentCount}/{item.targetCount}
          </Text>
        </View>
        <View style={[styles.statusPill, { backgroundColor: statusStyle.bg }]}>
          <Text style={[styles.statusText, { color: statusStyle.text }]}>{statusStyle.label}</Text>
        </View>
      </View>

      <View style={styles.userRow}>
        <MaterialCommunityIcons name="account-outline" size={16} color="#64748B" />
        <Text style={styles.userText}>
          {item.user?.name || 'Customer'}
          {item.user?.phone ? ` · ${item.user.phone}` : ''}
        </Text>
      </View>

      <View style={styles.rewardBox}>
        <MaterialCommunityIcons name="gift-outline" size={16} color="#B45309" />
        <Text style={styles.rewardText}>{item.rewardDescription || 'No reward description'}</Text>
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progress}%` }]} />
      </View>
      <Text style={styles.progressLabel}>{progress}% complete</Text>

      <View style={styles.metaRow}>
        <Text style={styles.metaText}>Expires: {formatMilestoneDate(item.expiresAt)}</Text>
        {daysLeft ? <Text style={styles.metaAccent}>{daysLeft}</Text> : null}
      </View>
    </TouchableOpacity>
  );
};

const UserMilestonesScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const [milestones, setMilestones] = useState<UserMilestone[]>([]);
  const [metrics, setMetrics] = useState<MilestoneMetrics>({
    total: 0,
    inProgress: 0,
    completed: 0,
    claimed: 0,
    cancelled: 0,
    expired: 0,
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadMilestones = useCallback(
    async (silent = false) => {
      if (!authToken) {
        setMilestones([]);
        setIsLoading(false);
        return;
      }

      try {
        if (!silent) setIsLoading(true);
        const response = await fetchCreatedMerchantMilestonesRequest(authToken);
        setMilestones(response.data || []);
        if (response.metrics) {
          setMetrics(response.metrics);
        }
      } catch (error: any) {
        if (!silent) {
          appAlert('Unable to load tasks', error?.message || 'Please try again.');
        }
        setMilestones([]);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [authToken],
  );

  useFocusEffect(
    useCallback(() => {
      loadMilestones(true);
    }, [loadMilestones]),
  );

  const filteredMilestones = useMemo(() => {
    if (statusFilter === 'ALL') return milestones;
    return milestones.filter((item) => String(item.status).toUpperCase() === statusFilter);
  }, [milestones, statusFilter]);

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader
        title="User Goals"
        subtitle="Customer milestone tasks assigned by you"
        rightElement={
          <TouchableOpacity
            style={styles.addBtn}
            activeOpacity={0.88}
            onPress={() => navigation.navigate('SelectMilestoneUserScreen')}
          >
            <MaterialCommunityIcons name="plus" size={18} color="#fff" />
          </TouchableOpacity>
        }
      />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading user tasks...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredMilestones}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                loadMilestones(true);
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListHeaderComponent={
            <>
              <MetricsRow metrics={metrics} />

              <View style={styles.filterRow}>
                {STATUS_FILTERS.map((filter) => {
                  const active = statusFilter === filter.id;
                  return (
                    <TouchableOpacity
                      key={filter.id}
                      style={[styles.filterChip, active && styles.filterChipActive]}
                      activeOpacity={0.88}
                      onPress={() => setStatusFilter(filter.id)}
                    >
                      <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                        {filter.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                style={styles.createBanner}
                activeOpacity={0.9}
                onPress={() => navigation.navigate('SelectMilestoneUserScreen')}
              >
                <View style={styles.createBannerIcon}>
                  <MaterialCommunityIcons name="account-star-outline" size={22} color={colors.primaryDark} />
                </View>
                <View style={styles.createBannerBody}>
                  <Text style={styles.createBannerTitle}>Add User Goal</Text>
                  <Text style={styles.createBannerSub}>Pick a customer and assign a milestone task</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </>
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="account-star-outline" size={34} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No user tasks yet</Text>
              <Text style={styles.emptySub}>
                {statusFilter === 'ALL'
                  ? 'Create a personalized milestone for a customer who interacts with your offers.'
                  : 'No goals match this filter.'}
              </Text>
              {statusFilter === 'ALL' ? (
                <TouchableOpacity
                  style={styles.emptyBtn}
                  activeOpacity={0.9}
                  onPress={() => navigation.navigate('SelectMilestoneUserScreen')}
                >
                  <Text style={styles.emptyBtnText}>Add User Goal</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          }
          renderItem={({ item }) => (
            <MilestoneCard
              item={item}
              onPress={() => navigation.navigate('UserMilestoneDetailScreen', { milestone: item })}
            />
          )}
        />
      )}
    </ScreenSafeArea>
  );
};

export default UserMilestonesScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: { padding: 14, paddingBottom: 24, gap: 12 },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  metricChip: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  metricValue: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  metricLabel: { fontSize: 10, color: '#64748B', fontWeight: '700' },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  filterChip: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipActive: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  filterChipText: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  filterChipTextActive: { color: colors.primaryDark },
  createBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: 14,
    marginBottom: 4,
  },
  createBannerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  createBannerBody: { flex: 1, gap: 2 },
  createBannerTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  createBannerSub: { fontSize: 12, color: '#64748B', lineHeight: 17 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
  },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardTitleWrap: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  cardSub: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  statusText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.2 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  userText: { fontSize: 12, color: '#475569', fontWeight: '600', flex: 1 },
  rewardBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    padding: 10,
  },
  rewardText: { flex: 1, fontSize: 12, color: '#92400E', fontWeight: '600', lineHeight: 18 },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  progressLabel: { fontSize: 11, color: '#64748B', fontWeight: '700' },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  metaText: { fontSize: 11, color: '#94A3B8', fontWeight: '600' },
  metaAccent: { fontSize: 11, color: '#2563EB', fontWeight: '800' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 8, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: '#334155', textAlign: 'center' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 19 },
  emptyBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  emptyBtnText: { color: '#fff', fontSize: 13, fontWeight: '800' },
});
