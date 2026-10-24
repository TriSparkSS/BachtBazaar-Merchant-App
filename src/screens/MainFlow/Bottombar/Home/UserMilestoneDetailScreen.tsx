import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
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
import { appAlert } from '../../../../services/dialogService';
import {
  cancelUserMilestoneRequest,
  fetchMerchantMilestoneByIdRequest,
  UserMilestone,
} from '../../../../services/milestoneApi';
import {
  canCancelMilestone,
  formatMilestoneDate,
  formatMilestoneDateTime,
  getMilestoneActionLabel,
  getMilestoneDaysLeft,
  getMilestoneProgressPercent,
  getMilestoneStatusStyle,
} from '../../../../helpers/milestoneUtils';

type RouteParams = {
  milestone: UserMilestone;
};

const DetailRow = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.detailRow}>
    <Text style={styles.detailLabel}>{label}</Text>
    <Text style={styles.detailValue}>{value}</Text>
  </View>
);

const UserMilestoneDetailScreen = () => {
  const route = useRoute<any>();
  const { authToken } = useAppContext();
  const initialMilestone = (route.params as RouteParams)?.milestone;

  const [milestone, setMilestone] = useState<UserMilestone | undefined>(initialMilestone);
  const [isLoading, setIsLoading] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!authToken || !initialMilestone?._id) return;
    try {
      setIsLoading(true);
      const response = await fetchMerchantMilestoneByIdRequest(authToken, initialMilestone._id);
      if (response.data) {
        setMilestone(response.data);
      }
    } catch {
      // Keep list payload if detail endpoint is unavailable.
    } finally {
      setIsLoading(false);
    }
  }, [authToken, initialMilestone?._id]);

  React.useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleCancel = () => {
    if (!authToken || !milestone?._id || isCancelling) return;

    appAlert(
      'Cancel user goal?',
      'This milestone will be marked as cancelled for the customer.',
      [
        { text: 'Keep Goal', style: 'cancel' },
        {
          text: 'Cancel Goal',
          style: 'destructive',
          onPress: async () => {
            try {
              setIsCancelling(true);
              const response = await cancelUserMilestoneRequest(authToken, milestone._id);
              if (response.data) {
                setMilestone(response.data);
              } else {
                setMilestone((prev) => (prev ? { ...prev, status: 'CANCELLED' } : prev));
              }
              appAlert('Goal cancelled', response.message || 'Milestone goal cancelled successfully.');
            } catch (error: any) {
              appAlert('Cancel failed', error?.message || 'Unable to cancel this goal.');
            } finally {
              setIsCancelling(false);
            }
          },
        },
      ],
    );
  };

  if (!milestone) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="User Goal Detail" />
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Goal details not found.</Text>
        </View>
      </ScreenSafeArea>
    );
  }

  const statusStyle = getMilestoneStatusStyle(milestone.status);
  const progress = getMilestoneProgressPercent(milestone);
  const daysLeft = getMilestoneDaysLeft(milestone.expiresAt);
  const showCancel = canCancelMilestone(milestone.status);

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="User Goal Detail" subtitle={milestone.title} />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <Text style={styles.heroTitle}>{milestone.title}</Text>
              <View style={[styles.statusPill, { backgroundColor: statusStyle.bg }]}>
                <Text style={[styles.statusText, { color: statusStyle.text }]}>{statusStyle.label}</Text>
              </View>
            </View>
            <Text style={styles.heroSub}>
              {getMilestoneActionLabel(milestone.actionType)} · {milestone.currentCount}/{milestone.targetCount}
            </Text>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress}%` }]} />
            </View>
            <Text style={styles.progressLabel}>{progress}% complete</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Customer</Text>
            <View style={styles.userCard}>
              <View style={styles.avatar}>
                <MaterialCommunityIcons name="account" size={22} color={colors.primaryDark} />
              </View>
              <View style={styles.userBody}>
                <Text style={styles.userName}>{milestone.user?.name || 'Customer'}</Text>
                {milestone.user?.phone ? <Text style={styles.userMeta}>{milestone.user.phone}</Text> : null}
                {milestone.user?.email ? <Text style={styles.userMeta}>{milestone.user.email}</Text> : null}
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Reward</Text>
            <View style={styles.rewardBox}>
              <MaterialCommunityIcons name="gift-outline" size={18} color="#B45309" />
              <Text style={styles.rewardText}>{milestone.rewardDescription || 'No reward description'}</Text>
            </View>
            {milestone.rewardClaimCode ? (
              <DetailRow label="Claim Code" value={milestone.rewardClaimCode} />
            ) : null}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Goal Details</Text>
            <DetailRow label="Action Type" value={getMilestoneActionLabel(milestone.actionType)} />
            <DetailRow label="Target Count" value={String(milestone.targetCount)} />
            <DetailRow label="Current Count" value={String(milestone.currentCount)} />
            <DetailRow label="Expires" value={formatMilestoneDate(milestone.expiresAt)} />
            {daysLeft ? <DetailRow label="Time Left" value={daysLeft} /> : null}
            <DetailRow label="Created" value={formatMilestoneDateTime(milestone.createdAt)} />
            {milestone.completedAt ? (
              <DetailRow label="Completed" value={formatMilestoneDateTime(milestone.completedAt)} />
            ) : null}
            {milestone.claimedAt ? (
              <DetailRow label="Claimed" value={formatMilestoneDateTime(milestone.claimedAt)} />
            ) : null}
          </View>

          {showCancel ? (
            <TouchableOpacity
              style={[styles.cancelBtn, isCancelling && styles.btnDisabled]}
              activeOpacity={0.9}
              disabled={isCancelling}
              onPress={handleCancel}
            >
              {isCancelling ? (
                <ActivityIndicator color="#B91C1C" />
              ) : (
                <>
                  <MaterialCommunityIcons name="close-circle-outline" size={18} color="#B91C1C" />
                  <Text style={styles.cancelBtnText}>Cancel User Goal</Text>
                </>
              )}
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      )}
    </ScreenSafeArea>
  );
};

export default UserMilestoneDetailScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 14, color: '#64748B', fontWeight: '600' },
  content: { padding: 14, paddingBottom: 28, gap: 12 },
  heroCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 10,
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  heroTitle: { flex: 1, fontSize: 18, fontWeight: '800', color: '#0F172A', lineHeight: 24 },
  heroSub: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  statusPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  statusText: { fontSize: 10, fontWeight: '800' },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  progressLabel: { fontSize: 12, color: '#64748B', fontWeight: '700' },
  section: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
  },
  sectionTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userBody: { flex: 1, gap: 2 },
  userName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  userMeta: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  rewardBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    padding: 12,
  },
  rewardText: { flex: 1, fontSize: 13, color: '#92400E', fontWeight: '600', lineHeight: 19 },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  detailLabel: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  detailValue: {
    flex: 1,
    fontSize: 12,
    color: '#0F172A',
    fontWeight: '700',
    textAlign: 'right',
  },
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 14,
    paddingVertical: 14,
  },
  cancelBtnText: { fontSize: 14, fontWeight: '800', color: '#B91C1C' },
  btnDisabled: { opacity: 0.6 },
});
