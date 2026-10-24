import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import OfferFeedbackModal from '../../../../components/OfferFeedbackModal';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  ExpiredOffer,
  fetchExpiredOfferByIdRequest,
  fetchOfferAnalyticsRequest,
  MerchantOffer,
  OfferAnalyticsSummary,
  republishExpiredOfferRequest,
} from '../../../../services/merchantApi';
import {
  formatDateLabel,
  getMonthGrid,
  normalizeDate,
  resolveBannerMediaUrl,
  toApiDate,
} from './bannerFlow/bannerFlowUtils';
import { formatRupee } from '../../../../helpers/currency';
import { formatMetricCount } from '../../../../helpers/analytics';

type RouteParams = {
  offer?: ExpiredOffer;
  offerId?: string;
};

const parseOfferDate = (value?: string) => {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return normalizeDate(parsed);
};

const formatOfferDateLabel = (value?: string) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const resolveOfferTypeLabel = (offerType: MerchantOffer['offer_type_id']) => {
  if (!offerType) return 'Offer';
  if (typeof offerType === 'string') return offerType;
  return offerType.label || offerType.value || offerType._id || 'Offer';
};

const InfoPill = ({ icon, label, value, full = false }: { icon: string; label: string; value: string; full?: boolean }) => (
  <View style={[styles.infoPill, full && styles.infoPillFull]}>
    <View style={styles.infoLabelRow}>
      <MaterialCommunityIcons name={icon as any} size={13} color="#2563EB" />
      <Text style={styles.infoLabel}>{label}</Text>
    </View>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

const AnalyticsPill = ({ icon, label, value }: { icon: string; label: string; value: string }) => (
  <View style={styles.analyticsPill}>
    <View style={styles.infoLabelRow}>
      <MaterialCommunityIcons name={icon as any} size={13} color="#2563EB" />
      <Text style={styles.infoLabel}>{label}</Text>
    </View>
    <Text style={styles.analyticsValue}>{value}</Text>
  </View>
);

const RepublishExpiredOfferScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { authToken } = useAppContext();
  const initialOffer = (route.params as RouteParams)?.offer;
  const offerId = (route.params as RouteParams)?.offerId || initialOffer?._id;

  const [offer, setOffer] = useState<ExpiredOffer | null>(initialOffer || null);
  const [isLoading, setIsLoading] = useState(!initialOffer);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [dateTarget, setDateTarget] = useState<'start' | 'end'>('start');
  const [showDateModal, setShowDateModal] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  const today = useMemo(() => normalizeDate(new Date()), []);
  const [startDateValue, setStartDateValue] = useState<Date>(() => today);
  const [endDateValue, setEndDateValue] = useState<Date>(() => {
    const end = new Date(today);
    end.setDate(end.getDate() + 3);
    return end;
  });
  const [analyticsSummary, setAnalyticsSummary] = useState<OfferAnalyticsSummary | null>(null);
  const [isAnalyticsLoading, setIsAnalyticsLoading] = useState(false);

  const loadOffer = useCallback(async () => {
    if (!authToken || !offerId) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const response = await fetchExpiredOfferByIdRequest(authToken, offerId);
      const nextOffer = response.data || null;
      setOffer(nextOffer);
      const start = parseOfferDate(nextOffer?.start_date) || today;
      const end = parseOfferDate(nextOffer?.end_date) || start;
      setStartDateValue(start >= today ? start : today);
      setEndDateValue(end >= start ? end : start);
    } catch (error: any) {
      appAlert('Expired offer', error?.message || 'Unable to load this expired offer.');
      navigation.goBack();
    } finally {
      setIsLoading(false);
    }
  }, [authToken, navigation, offerId, today]);

  useEffect(() => {
    if (!initialOffer) {
      loadOffer();
      return;
    }
    const start = parseOfferDate(initialOffer.start_date) || today;
    const end = parseOfferDate(initialOffer.end_date) || start;
    setStartDateValue(start >= today ? start : today);
    setEndDateValue(end >= start ? end : start);
  }, [initialOffer, loadOffer, today]);

  const originalDateRange = useMemo(() => {
    if (!offer) return '-';
    const start = formatOfferDateLabel(offer.start_date);
    const end = formatOfferDateLabel(offer.end_date);
    return `${start} - ${end}`;
  }, [offer]);

  useEffect(() => {
    if (!authToken || !offer?._id) {
      setAnalyticsSummary(null);
      return;
    }

    let cancelled = false;

    const loadAnalytics = async () => {
      try {
        setIsAnalyticsLoading(true);
        const response = await fetchOfferAnalyticsRequest(authToken, offer._id);
        if (!cancelled) {
          setAnalyticsSummary(response.summary || null);
        }
      } catch {
        if (!cancelled) {
          setAnalyticsSummary({
            totalClicks: 0,
            totalRedeems: 0,
            totalClaims: 0,
            totalFootfall: 0,
            clickToRedeemRate: '0%',
            redeemToClaimRate: '0%',
          });
        }
      } finally {
        if (!cancelled) {
          setIsAnalyticsLoading(false);
        }
      }
    };

    loadAnalytics();

    return () => {
      cancelled = true;
    };
  }, [authToken, offer?._id]);

  const calendarCells = useMemo(() => getMonthGrid(calendarMonth), [calendarMonth]);
  const canGoToPreviousCalendarMonth = useMemo(() => {
    const monthStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const todayMonthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    return monthStart > todayMonthStart;
  }, [calendarMonth, today]);

  const openDatePicker = (target: 'start' | 'end') => {
    setDateTarget(target);
    const anchor = target === 'end' ? endDateValue : startDateValue;
    setCalendarMonth(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
    setShowDateModal(true);
  };

  const selectDate = (date: Date) => {
    const picked = normalizeDate(date);
    if (picked < today) {
      appAlert('Invalid date', 'Past dates are not allowed.');
      return;
    }
    if (dateTarget === 'start') {
      setStartDateValue(picked);
      if (endDateValue < picked) setEndDateValue(picked);
    } else if (picked < startDateValue) {
      appAlert('Invalid end date', 'End date cannot be earlier than start date.');
      return;
    } else {
      setEndDateValue(picked);
    }
    setShowDateModal(false);
  };

  const handleRepublish = async () => {
    if (!authToken || !offer?._id || isSubmitting) return;
    if (endDateValue < startDateValue) {
      appAlert('Invalid dates', 'End date cannot be earlier than start date.');
      return;
    }

    try {
      setIsSubmitting(true);
      await republishExpiredOfferRequest(authToken, offer._id, {
        startDate: toApiDate(startDateValue),
        endDate: toApiDate(endDateValue),
        title: offer.title || 'Offer',
        description: offer.description || '',
        discountPercentage: Number(offer.discount_percentage ?? 0),
        discountValue: Number(offer.discount_value ?? 0),
        claimLimit: Number(offer.claim_limit ?? offer.number_of_winners ?? 0),
      });
      setShowFeedbackModal(true);
    } catch (error: any) {
      appAlert('Republish failed', error?.message || 'Unable to republish this offer right now.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const thumbnailUri = resolveBannerMediaUrl(offer?.thumbnail);

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Expired Offer" subtitle="Offer details, analytics, and republish" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : !offer ? (
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Offer not found.</Text>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {thumbnailUri ? (
              <Image source={{ uri: thumbnailUri }} style={styles.heroImage} resizeMode="contain" />
            ) : (
              <View style={[styles.heroImage, styles.thumbnailPlaceholder]}>
                <MaterialCommunityIcons name="image-outline" size={32} color="#94A3B8" />
              </View>
            )}

            <View style={styles.card}>
              <View style={styles.expiredBadgeRow}>
                <View style={styles.expiredBadge}>
                  <MaterialCommunityIcons name="clock-alert-outline" size={12} color="#B45309" />
                  <Text style={styles.expiredBadgeText}>EXPIRED</Text>
                </View>
              </View>

              <Text style={styles.offerTitle}>{offer.title || 'Untitled Offer'}</Text>
              <Text style={styles.offerDescription}>{offer.description || 'No description available.'}</Text>

              <View style={styles.infoGrid}>
                <InfoPill icon="tag-outline" label="Type" value={resolveOfferTypeLabel(offer.offer_type_id)} />
                <InfoPill
                  icon="calendar-range"
                  label="Display"
                  value={(offer.display_type || 'offer').toUpperCase()}
                />
                <InfoPill icon="percent-outline" label="Discount" value={`${offer.discount_percentage || 0}%`} />
                <InfoPill
                  icon="ticket-confirmation-outline"
                  label="Claim Limit"
                  value={`${offer.claim_limit ?? offer.number_of_winners ?? 0}`}
                />
                <InfoPill
                  icon="currency-inr"
                  label="Min Purchase"
                  value={formatRupee(offer.minimum_purchase_amount || 0)}
                />
                <InfoPill icon="clock-outline" label="Original Dates" value={originalDateRange} full />
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Campaign History</Text>
              <View style={styles.statusRow}>
                <View style={styles.statusDot} />
                <Text style={styles.statusText}>This offer has expired</Text>
              </View>
              <Text style={styles.metaText}>Created: {formatOfferDateLabel(offer.createdAt)}</Text>
              <Text style={styles.metaText}>Updated: {formatOfferDateLabel(offer.updatedAt)}</Text>
              <Text style={styles.metaText}>Ended: {formatOfferDateLabel(offer.end_date)}</Text>
            </View>

            <View style={styles.card}>
              <View style={styles.analyticsHeader}>
                <View style={styles.analyticsHeaderLeft}>
                  <MaterialCommunityIcons name="chart-line" size={20} color={colors.primaryDark} />
                  <Text style={styles.sectionTitle}>Offer Analytics</Text>
                </View>
                <TouchableOpacity
                  style={styles.usersLink}
                  activeOpacity={0.85}
                  onPress={() =>
                    navigation.navigate('OfferClaimedUsersScreen', {
                      offerId: offer._id,
                      offerTitle: offer.title || 'Untitled Offer',
                    })
                  }
                >
                  <MaterialCommunityIcons name="account-group-outline" size={16} color={colors.primaryDark} />
                  <Text style={styles.usersLinkText}>Users</Text>
                  {!isAnalyticsLoading ? (
                    <View style={styles.usersCountBadge}>
                      <Text style={styles.usersCountBadgeText}>
                        {formatMetricCount(analyticsSummary?.totalClaims)}
                      </Text>
                    </View>
                  ) : null}
                  <MaterialCommunityIcons name="chevron-right" size={18} color="#64748B" />
                </TouchableOpacity>
              </View>

              {isAnalyticsLoading ? (
                <ActivityIndicator size="small" color={colors.primary} style={styles.analyticsLoader} />
              ) : (
                <>
                  <View style={styles.analyticsGrid}>
                    <AnalyticsPill
                      icon="cursor-default-click-outline"
                      label="Clicks"
                      value={formatMetricCount(analyticsSummary?.totalClicks)}
                    />
                    <AnalyticsPill
                      icon="ticket-confirmation-outline"
                      label="Redeems"
                      value={formatMetricCount(analyticsSummary?.totalRedeems)}
                    />
                    <AnalyticsPill
                      icon="account-check-outline"
                      label="Claims"
                      value={formatMetricCount(analyticsSummary?.totalClaims)}
                    />
                    <AnalyticsPill
                      icon="store-check-outline"
                      label="Footfall"
                      value={formatMetricCount(analyticsSummary?.totalFootfall)}
                    />
                  </View>

                  <View style={styles.rateRow}>
                    <Text style={styles.rateText}>
                      Click to redeem: {analyticsSummary?.clickToRedeemRate || '0%'}
                    </Text>
                    <Text style={styles.rateText}>
                      Redeem to claim: {analyticsSummary?.redeemToClaimRate || '0%'}
                    </Text>
                  </View>
                </>
              )}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Republish Offer</Text>
              <Text style={styles.noteText}>
                Offer details stay the same. Pick new campaign dates to bring this offer back live.
              </Text>
              <Text style={styles.sectionSubtitle}>New Campaign Dates</Text>
              <View style={styles.dateRow}>
                <TouchableOpacity style={styles.datePickBtn} onPress={() => openDatePicker('start')}>
                  <MaterialCommunityIcons name="calendar-month-outline" size={16} color="#64748B" />
                  <Text style={styles.datePickText}>{formatDateLabel(startDateValue)}</Text>
                </TouchableOpacity>
                <Text style={styles.toText}>to</Text>
                <TouchableOpacity style={styles.datePickBtn} onPress={() => openDatePicker('end')}>
                  <MaterialCommunityIcons name="calendar-month-outline" size={16} color="#64748B" />
                  <Text style={styles.datePickText}>{formatDateLabel(endDateValue)}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.republishBtn, isSubmitting && styles.btnDisabled]}
              activeOpacity={0.9}
              disabled={isSubmitting}
              onPress={handleRepublish}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <MaterialCommunityIcons name="refresh" size={18} color="#fff" />
                  <Text style={styles.republishBtnText}>Republish Offer</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </>
      )}

      <Modal visible={showDateModal} transparent animationType="fade" onRequestClose={() => setShowDateModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.calendarHeader}>
              <TouchableOpacity
                disabled={!canGoToPreviousCalendarMonth}
                onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
                style={[styles.calendarNavBtn, !canGoToPreviousCalendarMonth && styles.calendarNavBtnDisabled]}
              >
                <MaterialCommunityIcons
                  name="chevron-left"
                  size={20}
                  color={canGoToPreviousCalendarMonth ? '#334155' : '#CBD5E1'}
                />
              </TouchableOpacity>
              <Text style={styles.calendarTitle}>
                {calendarMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </Text>
              <TouchableOpacity
                style={styles.calendarNavBtn}
                onPress={() => setCalendarMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
              >
                <MaterialCommunityIcons name="chevron-right" size={20} color="#334155" />
              </TouchableOpacity>
            </View>

            <View style={styles.weekRow}>
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                <Text key={day} style={styles.weekText}>{day}</Text>
              ))}
            </View>

            <View style={styles.calendarGrid}>
              {calendarCells.map((cell, index) => {
                if (!cell) return <View style={styles.calendarCellEmpty} key={`empty-${index}`} />;
                const disabled = normalizeDate(cell) < today;
                const selected =
                  (dateTarget === 'start' && normalizeDate(cell).getTime() === startDateValue.getTime()) ||
                  (dateTarget === 'end' && normalizeDate(cell).getTime() === endDateValue.getTime());
                return (
                  <TouchableOpacity
                    key={cell.toISOString()}
                    style={[
                      styles.calendarCell,
                      selected && styles.calendarCellSelected,
                      disabled && styles.calendarCellDisabled,
                    ]}
                    disabled={disabled}
                    onPress={() => selectDate(cell)}
                  >
                    <Text
                      style={[
                        styles.calendarCellText,
                        selected && styles.calendarCellTextSelected,
                        disabled && styles.calendarCellTextDisabled,
                      ]}
                    >
                      {cell.getDate()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {authToken && offer?._id ? (
        <OfferFeedbackModal
          visible={showFeedbackModal}
          offerId={offer._id}
          offerTitle={offer.title || 'Offer'}
          authToken={authToken}
          onClose={() => {
            setShowFeedbackModal(false);
            navigation.navigate('BottomStack', { screen: 'BannerScreen' });
          }}
          onComplete={() => {
            setShowFeedbackModal(false);
            navigation.navigate('BottomStack', { screen: 'BannerScreen' });
          }}
        />
      ) : null}
    </ScreenSafeArea>
  );
};

export default RepublishExpiredOfferScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 14, color: '#64748B' },
  content: { padding: 14, paddingBottom: 24, gap: 12 },
  heroImage: { width: '100%', height: 180, borderRadius: 16, backgroundColor: '#E2E8F0' },
  thumbnailPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
  },
  expiredBadgeRow: { flexDirection: 'row' },
  expiredBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  expiredBadgeText: { fontSize: 10, fontWeight: '800', color: '#B45309', letterSpacing: 0.4 },
  offerTitle: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  offerDescription: { fontSize: 13, lineHeight: 19, color: '#64748B' },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  infoPill: {
    width: '48.5%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 10,
    gap: 4,
  },
  infoPillFull: { width: '100%' },
  infoLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  infoLabel: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  infoValue: { fontSize: 13, color: '#0F172A', fontWeight: '700' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#EF4444' },
  statusText: { fontSize: 13, color: '#334155', fontWeight: '700' },
  metaText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  analyticsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  analyticsHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  usersLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  usersLinkText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  usersCountBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EFF6FF',
  },
  usersCountBadgeText: { fontSize: 11, fontWeight: '800', color: '#2563EB' },
  analyticsLoader: { alignSelf: 'center', marginVertical: 8 },
  analyticsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  analyticsPill: {
    width: '48.5%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 10,
    gap: 4,
  },
  analyticsValue: { fontSize: 18, color: '#0F172A', fontWeight: '800' },
  rateRow: { gap: 4, paddingTop: 2 },
  rateText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  noteText: { fontSize: 12, color: '#64748B', lineHeight: 18 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  sectionSubtitle: { fontSize: 13, fontWeight: '700', color: '#334155' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  datePickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
  },
  datePickText: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  toText: { fontSize: 12, color: '#64748B', fontWeight: '700' },
  footer: {
    padding: 14,
    paddingBottom: 20,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#fff',
  },
  republishBtn: {
    height: 50,
    borderRadius: 14,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  republishBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  btnDisabled: { opacity: 0.65 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
  },
  calendarHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  calendarNavBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  calendarNavBtnDisabled: { opacity: 0.4 },
  calendarTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  weekRow: { flexDirection: 'row', marginBottom: 8 },
  weekText: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: '#94A3B8' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCellEmpty: { width: '14.28%', aspectRatio: 1 },
  calendarCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  calendarCellSelected: { backgroundColor: colors.primary },
  calendarCellDisabled: { opacity: 0.35 },
  calendarCellText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  calendarCellTextSelected: { color: '#fff' },
  calendarCellTextDisabled: { color: '#CBD5E1' },
});
