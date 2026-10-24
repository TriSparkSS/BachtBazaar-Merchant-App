import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import ScreenFooter from '../../../../components/ScreenFooter';
import { colors } from '../../../../helpers/styles';
import { formatRupee } from '../../../../helpers/currency';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { closeMerchantBidRequest, MerchantBidHistoryRecord } from '../../../../services/merchantApi';
import { getBidStatusStyle, isBidClosable } from './userRequests/userRequestUtils';

const formatDateTime = (value?: string | null) => {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const MerchantBidHistoryDetailScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken } = useAppContext();
  const initialBid = route.params?.bid as MerchantBidHistoryRecord | undefined;
  const [bid, setBid] = useState(initialBid);
  const [isClosing, setIsClosing] = useState(false);

  const statusStyle = getBidStatusStyle(bid?.status || 'submitted');
  const canClose = useMemo(() => isBidClosable(bid?.status), [bid?.status]);

  const handleCloseBid = () => {
    if (!authToken || !bid?._id || !canClose) {
      return;
    }

    appAlert(
      'Close this bid?',
      'Your offer will be withdrawn and will no longer be visible to the customer.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Close Bid',
          style: 'destructive',
          onPress: async () => {
            try {
              setIsClosing(true);
              const response = await closeMerchantBidRequest(authToken, bid._id);
              const nextStatus = String(response?.data?.status || 'closed');
              setBid((current) => (current ? { ...current, status: nextStatus } : current));
              appAlert('Bid closed', response.message || 'Your bid has been closed successfully.', [
                { text: 'OK', onPress: () => navigation.goBack() },
              ]);
            } catch (error: any) {
              appAlert('Close failed', error?.message || 'Unable to close this bid right now.');
            } finally {
              setIsClosing(false);
            }
          },
        },
      ],
    );
  };

  if (!bid) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="Bid Details" />
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyText}>Bid details not found.</Text>
        </View>
      </ScreenSafeArea>
    );
  }

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Bid Details" subtitle="Your submitted offer" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.heroCard}>
          <Text style={styles.requestTitle}>{bid.requestTitle}</Text>
          {!!bid.categoryLabel && <Text style={styles.categoryText}>{bid.categoryLabel}</Text>}
          <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg, borderColor: statusStyle.border }]}>
            <Text style={[styles.statusText, { color: statusStyle.text }]}>
              {bid.status.charAt(0).toUpperCase() + bid.status.slice(1)}
            </Text>
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Your Offer</Text>
          <Text style={styles.offerPrice}>{formatRupee(bid.offerPrice)}</Text>
          {bid.requestBudget != null ? (
            <Text style={styles.budgetHint}>Customer budget: {formatRupee(bid.requestBudget)}</Text>
          ) : null}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Request Details</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Timeframe</Text>
            <Text style={styles.value}>{bid.requestTimeframe || '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Request Status</Text>
            <Text style={styles.value}>{bid.requestStatus || '—'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Expires At</Text>
            <Text style={styles.value}>{formatDateTime(bid.requestExpiresAt)}</Text>
          </View>
          {!!bid.requestDescription && (
            <>
              <View style={styles.divider} />
              <Text style={styles.label}>Description</Text>
              <Text style={styles.description}>{bid.requestDescription}</Text>
            </>
          )}
        </View>

        {bid.additionalOfferNotes?.trim() ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Additional Offer Notes</Text>
            <Text style={styles.description}>{bid.additionalOfferNotes.trim()}</Text>
          </View>
        ) : null}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Submission Info</Text>
          <View style={styles.row}>
            <MaterialCommunityIcons name="calendar-clock" size={18} color="#64748B" />
            <View style={styles.rowContent}>
              <Text style={styles.label}>Submitted on</Text>
              <Text style={styles.value}>{formatDateTime(bid.createdAt)}</Text>
            </View>
          </View>
          {bid.quickTemplateIds?.length ? (
            <>
              <View style={styles.divider} />
              <Text style={styles.label}>Quick templates attached</Text>
              <Text style={styles.value}>{bid.quickTemplateIds.length} selected</Text>
            </>
          ) : null}
        </View>

        {canClose ? (
          <View style={styles.closeInfoCard}>
            <MaterialCommunityIcons name="information-outline" size={18} color="#B45309" />
            <Text style={styles.closeInfoText}>
              You can close this bid if you no longer want to compete on this request.
            </Text>
          </View>
        ) : null}
      </ScrollView>

      {canClose ? (
        <ScreenFooter absolute={false}>
          <TouchableOpacity
            style={[styles.closeBtn, isClosing && styles.closeBtnDisabled]}
            onPress={handleCloseBid}
            disabled={isClosing}
            activeOpacity={0.9}
          >
            {isClosing ? (
              <ActivityIndicator color="#991B1B" />
            ) : (
              <>
                <MaterialCommunityIcons name="close-circle-outline" size={18} color="#991B1B" />
                <Text style={styles.closeBtnText}>Close Bid</Text>
              </>
            )}
          </TouchableOpacity>
        </ScreenFooter>
      ) : null}
    </ScreenSafeArea>
  );
};

export default MerchantBidHistoryDetailScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FA' },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#64748B' },
  content: { padding: 16, paddingBottom: 24, gap: 14 },
  heroCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E8EDF4',
  },
  requestTitle: { fontSize: 20, fontWeight: '800', color: colors.darkblue },
  categoryText: { fontSize: 13, color: '#64748B', marginTop: 4, fontWeight: '600' },
  statusBadge: {
    alignSelf: 'flex-start',
    marginTop: 12,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
  },
  statusText: { fontSize: 12, fontWeight: '800' },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E8EDF4',
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.darkblue, marginBottom: 10 },
  offerPrice: { fontSize: 32, fontWeight: '800', color: colors.primaryDark },
  budgetHint: { fontSize: 13, color: '#64748B', marginTop: 6, fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  rowContent: { flex: 1, marginLeft: 10 },
  label: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  value: { fontSize: 14, fontWeight: '800', color: colors.darkblue, textAlign: 'right', flexShrink: 1 },
  divider: { height: 1, backgroundColor: '#F1F5F9', marginVertical: 12 },
  description: { fontSize: 14, color: colors.darkblue, lineHeight: 21, marginTop: 6 },
  closeInfoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  closeInfoText: { flex: 1, fontSize: 13, color: '#92400E', lineHeight: 19, fontWeight: '600' },
  closeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  closeBtnDisabled: { opacity: 0.6 },
  closeBtnText: { fontSize: 14, fontWeight: '800', color: '#991B1B' },
});
