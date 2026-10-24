import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../../../../helpers/styles';
import { useBottomTabScrollPadding } from '../../../../helpers/safeArea';
import { useBottomTabContext } from '../../../../navigation/MainStack/BottomStack/BottomTabContext';
import { useAppContext } from '../../../../context/AppContext';
import {
  formatInsightDate,
  formatMetricCount,
  formatOverviewLabel,
  INSIGHTS_PERIOD_OPTIONS,
  resolveHighestClaimedOfferLabel,
  resolveOfferClaimsScore,
  resolveOfferRedemptionScore,
} from '../../../../helpers/analyticsInsights';
import { appAlert } from '../../../../services/dialogService';
import {
  fetchHighestRedemptionOffersRequest,
  fetchMerchantAnalyticsRequest,
  fetchTopPerformingOffersRequest,
  MerchantAnalyticsDailyPoint,
  MerchantAnalyticsSummary,
  OfferAnalyticsRankItem,
} from '../../../../services/merchantApi';

const CARD_WIDTH = (Dimensions.get('window').width - 36) / 2;

const CORE_METRICS = [
  { key: 'totalViewers' as const, label: 'Store View', icon: 'eye-outline', bg: '#DDF5E8', color: '#16A34A' },
  { key: 'offerClicks' as const, label: 'Offer View', icon: 'cursor-default-click-outline', bg: '#EAE4FF', color: '#7C3AED' },
  { key: 'redeems' as const, label: 'Redeem', icon: 'ticket-confirmation-outline', bg: '#DCEEFF', color: '#2563EB' },
  { key: 'footfall' as const, label: 'Footfall', icon: 'store-check-outline', bg: '#FFE8D6', color: '#EA580C' },
];

type MetricCardProps = {
  label: string;
  value: string;
  icon: string;
  bg: string;
  color: string;
};

const MetricCard = ({ label, value, icon, bg, color }: MetricCardProps) => (
  <View style={[styles.metricCard, { backgroundColor: bg }]}>
    <View style={[styles.metricIcon, { backgroundColor: '#fff' }]}>
      <MaterialCommunityIcons name={icon as any} size={16} color={color} />
    </View>
    <Text style={styles.metricValue}>{value}</Text>
    <Text style={styles.metricLabel}>{label}</Text>
  </View>
);

const OfferRankRow = ({
  item,
  index,
  accent,
  mode,
}: {
  item: OfferAnalyticsRankItem;
  index: number;
  accent: string;
  mode: 'claims' | 'redemptions';
}) => {
  const claims = resolveOfferClaimsScore(item);
  const redemptions = resolveOfferRedemptionScore(item);
  const score = mode === 'claims' ? claims : redemptions;
  const scoreLabel = mode === 'claims' ? 'claims' : 'redeems';

  return (
    <View style={styles.offerRow}>
      <View style={[styles.offerRank, { backgroundColor: `${accent}14` }]}>
        <Text style={[styles.offerRankText, { color: accent }]}>{index + 1}</Text>
      </View>
      {item.thumbnail ? (
        <Image source={{ uri: item.thumbnail }} style={styles.offerThumb} resizeMode="contain" />
      ) : (
        <View style={[styles.offerThumb, styles.offerThumbPlaceholder]}>
          <MaterialCommunityIcons name="ticket-percent-outline" size={14} color="#94A3B8" />
        </View>
      )}
      <View style={styles.offerBody}>
        <Text style={styles.offerTitle} numberOfLines={1}>
          {item.title || item.name || 'Offer'}
        </Text>
        <Text style={styles.offerMeta}>
          {formatMetricCount(claims)} claims · {formatMetricCount(redemptions)} redeems
          {item.conversionRate ? ` · ${item.conversionRate}` : ''}
        </Text>
      </View>
      <View style={styles.offerScoreWrap}>
        <Text style={[styles.offerScore, { color: accent }]}>{formatMetricCount(score)}</Text>
        <Text style={styles.offerScoreLabel}>{scoreLabel}</Text>
      </View>
    </View>
  );
};

const InsightsScreen = () => {
  const bottomTabContext = useBottomTabContext();
  const { authToken } = useAppContext();
  const bottomPadding = useBottomTabScrollPadding();
  const [selectedDays, setSelectedDays] = useState(7);
  const [summary, setSummary] = useState<MerchantAnalyticsSummary | null>(null);
  const [dailyBreakdown, setDailyBreakdown] = useState<MerchantAnalyticsDailyPoint[]>([]);
  const [topPerforming, setTopPerforming] = useState<OfferAnalyticsRankItem[]>([]);
  const [highestRedemption, setHighestRedemption] = useState<OfferAnalyticsRankItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadInsights = useCallback(
    async (refresh = false) => {
      if (!authToken) {
        setSummary(null);
        setDailyBreakdown([]);
        setTopPerforming([]);
        setHighestRedemption([]);
        setIsLoading(false);
        return;
      }

      try {
        if (refresh) setRefreshing(true);
        else setIsLoading(true);

        const [analyticsRes, topRes, highestRes] = await Promise.all([
          fetchMerchantAnalyticsRequest(authToken, selectedDays),
          fetchTopPerformingOffersRequest(authToken, selectedDays),
          fetchHighestRedemptionOffersRequest(authToken, selectedDays),
        ]);

        setSummary(analyticsRes.summary || null);
        setDailyBreakdown(analyticsRes.dailyBreakdown || []);
        setTopPerforming(topRes.data || []);
        setHighestRedemption(highestRes.data || []);
      } catch (error: any) {
        appAlert('Insights', error?.message || 'Unable to load analytics right now.');
        setSummary(null);
        setDailyBreakdown([]);
        setTopPerforming([]);
        setHighestRedemption([]);
      } finally {
        setIsLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, selectedDays],
  );

  useFocusEffect(
    useCallback(() => {
      loadInsights();
    }, [loadInsights]),
  );

  const overview = summary?.merchantStatsOverview;
  const conversion = summary?.conversionRates;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Insights</Text>
          <Text style={styles.headerSub}>Performance overview for your store</Text>
        </View>
        <View style={styles.headerIcon}>
          <MaterialCommunityIcons name="chart-bar" size={18} color={colors.primary} />
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: bottomPadding }]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadInsights(true)} colors={[colors.primary]} />
        }
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.periodRow}>
          {INSIGHTS_PERIOD_OPTIONS.map((option) => {
            const selected = selectedDays === option.days;
            return (
              <TouchableOpacity
                key={option.days}
                style={[styles.periodChip, selected && styles.periodChipActive]}
                activeOpacity={0.85}
                onPress={() => setSelectedDays(option.days)}
              >
                <Text style={[styles.periodChipText, selected && styles.periodChipTextActive]}>{option.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {isLoading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <>
            <View style={styles.heroStrip}>
              <MaterialCommunityIcons name="calendar-range" size={16} color={colors.primary} />
              <Text style={styles.heroStripText}>
                Showing data for the last <Text style={styles.heroStripBold}>{selectedDays} days</Text>
              </Text>
            </View>

            <View style={styles.metricsGrid}>
              {CORE_METRICS.map((metric) => (
                <MetricCard
                  key={metric.key}
                  label={metric.label}
                  value={formatMetricCount(summary?.[metric.key])}
                  icon={metric.icon}
                  bg={metric.bg}
                  color={metric.color}
                />
              ))}
            </View>

            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Conversion Rates</Text>
              <View style={styles.conversionRow}>
                <View style={styles.conversionItem}>
                  <Text style={styles.conversionLabel}>Click to Redeem</Text>
                  <Text style={styles.conversionValue}>{conversion?.clickToRedeem || '0%'}</Text>
                </View>
                <View style={styles.conversionDivider} />
                <View style={styles.conversionItem}>
                  <Text style={styles.conversionLabel}>Redeem to Footfall</Text>
                  <Text style={styles.conversionValue}>{conversion?.redeemToClaimFootfall || '0%'}</Text>
                </View>
              </View>
            </View>

            {overview ? (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Customer Overview</Text>
                <View style={styles.overviewGrid}>
                  <OverviewPill label={formatOverviewLabel('BANNER_VIEWS')} value={formatMetricCount(overview.BANNER_VIEWS)} />
                  <OverviewPill label={formatOverviewLabel('CUSTOMER_VISITS')} value={formatMetricCount(overview.CUSTOMER_VISITS)} />
                  <OverviewPill label={formatOverviewLabel('NEW_CUSTOMERS')} value={formatMetricCount(overview.NEW_CUSTOMERS)} />
                  <OverviewPill label={formatOverviewLabel('REPEAT_CUSTOMERS')} value={formatMetricCount(overview.REPEAT_CUSTOMERS)} />
                </View>
                <View style={styles.highlightRow}>
                  <MaterialCommunityIcons name="calendar-star" size={15} color="#CA8A04" />
                  <Text style={styles.highlightText}>
                    Best redemption day: {formatInsightDate(overview.HIGHEST_REDEMPTION_DAY?.date)} (
                    {formatMetricCount(overview.HIGHEST_REDEMPTION_DAY?.count)})
                  </Text>
                </View>
                <View style={styles.highlightRow}>
                  <MaterialCommunityIcons name="ticket-percent-outline" size={15} color={colors.primary} />
                  <Text style={styles.highlightText}>
                    Top claimed offer: {resolveHighestClaimedOfferLabel(overview.HIGHEST_CLAIMED_OFFER)}
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Daily Trend</Text>
              {dailyBreakdown.length === 0 ? (
                <View style={styles.emptyBlock}>
                  <MaterialCommunityIcons name="chart-timeline-variant" size={24} color="#94A3B8" />
                  <Text style={styles.emptyText}>No daily activity recorded for this period.</Text>
                </View>
              ) : (
                dailyBreakdown.slice(0, 7).map((day, index) => {
                  const maxVal = Math.max(day.totalViewers ?? 0, day.offerClicks ?? 0, day.redeems ?? 0, day.footfall ?? 0, 1);
                  const barWidth = `${Math.round(((day.offerClicks ?? 0) / maxVal) * 100)}%`;
                  return (
                    <View key={`${day.date}-${index}`} style={styles.dailyRow}>
                      <Text style={styles.dailyDate}>{formatInsightDate(day.date)}</Text>
                      <View style={styles.dailyBarTrack}>
                        <View style={[styles.dailyBarFill, { width: barWidth }]} />
                      </View>
                      <Text style={styles.dailyValue}>{formatMetricCount(day.offerClicks)}</Text>
                    </View>
                  );
                })
              )}
            </View>

            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Top Performing Offers</Text>
                <MaterialCommunityIcons name="trending-up" size={16} color="#16A34A" />
              </View>
              {topPerforming.length === 0 ? (
                <Text style={styles.emptyInline}>No top performing offers yet.</Text>
              ) : (
                topPerforming.slice(0, 5).map((item, index) => (
                  <OfferRankRow
                    key={item._id || item.offerId || `top-${index}`}
                    item={item}
                    index={index}
                    accent="#16A34A"
                    mode="claims"
                  />
                ))
              )}
            </View>

            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Highest Redemption Offers</Text>
                <MaterialCommunityIcons name="fire" size={16} color="#EA580C" />
              </View>
              {highestRedemption.length === 0 ? (
                <Text style={styles.emptyInline}>No redemption data yet.</Text>
              ) : (
                highestRedemption.slice(0, 5).map((item, index) => (
                  <OfferRankRow
                    key={item._id || item.offerId || `high-${index}`}
                    item={item}
                    index={index}
                    accent="#EA580C"
                    mode="redemptions"
                  />
                ))
              )}
            </View>

            <TouchableOpacity
              style={styles.offersLink}
              activeOpacity={0.85}
              onPress={() => bottomTabContext?.setActiveTab('BannerScreen')}
            >
              <MaterialCommunityIcons name="tag-outline" size={16} color={colors.primary} />
              <Text style={styles.offersLinkText}>Manage offers</Text>
              <MaterialCommunityIcons name="chevron-right" size={18} color={colors.primary} />
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
};

const OverviewPill = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.overviewPill}>
    <Text style={styles.overviewValue}>{value}</Text>
    <Text style={styles.overviewLabel}>{label}</Text>
  </View>
);

export default InsightsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#E8ECF2',
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  headerSub: { fontSize: 11, color: '#64748B', marginTop: 2, fontWeight: '600' },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 12, gap: 10 },
  periodRow: { gap: 8, paddingBottom: 2 },
  periodChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  periodChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  periodChipText: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  periodChipTextActive: { color: '#fff' },
  loaderWrap: { paddingVertical: 48, alignItems: 'center' },
  heroStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  heroStripText: { flex: 1, fontSize: 12, color: '#475569', fontWeight: '600' },
  heroStripBold: { fontWeight: '800', color: colors.primaryDark },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricCard: {
    width: CARD_WIDTH,
    borderRadius: 14,
    padding: 12,
    gap: 6,
  },
  metricIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  metricLabel: { fontSize: 11, fontWeight: '700', color: '#475569' },
  sectionCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 10,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  conversionRow: { flexDirection: 'row', alignItems: 'center' },
  conversionItem: { flex: 1, gap: 2 },
  conversionLabel: { fontSize: 10, color: '#64748B', fontWeight: '700', textTransform: 'uppercase' },
  conversionValue: { fontSize: 18, fontWeight: '800', color: colors.primaryDark },
  conversionDivider: { width: 1, height: 36, backgroundColor: '#E2E8F0', marginHorizontal: 10 },
  overviewGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  overviewPill: {
    width: '48%',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 10,
    gap: 2,
    borderWidth: 1,
    borderColor: '#EEF2F7',
  },
  overviewValue: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  overviewLabel: { fontSize: 10, color: '#64748B', fontWeight: '700' },
  highlightRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  highlightText: { flex: 1, fontSize: 11, color: '#475569', fontWeight: '600', lineHeight: 16 },
  dailyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dailyDate: { width: 52, fontSize: 10, color: '#64748B', fontWeight: '700' },
  dailyBarTrack: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  dailyBarFill: { height: '100%', borderRadius: 999, backgroundColor: colors.primary },
  dailyValue: { width: 28, fontSize: 10, fontWeight: '800', color: '#0F172A', textAlign: 'right' },
  offerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  offerRank: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerRankText: { fontSize: 12, fontWeight: '800' },
  offerThumb: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  offerThumbPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  offerBody: { flex: 1, gap: 2 },
  offerTitle: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  offerMeta: { fontSize: 10, color: '#94A3B8', fontWeight: '600' },
  offerScoreWrap: { alignItems: 'flex-end', gap: 1 },
  offerScore: { fontSize: 13, fontWeight: '800' },
  offerScoreLabel: { fontSize: 9, color: '#94A3B8', fontWeight: '700', textTransform: 'uppercase' },
  emptyBlock: { alignItems: 'center', gap: 6, paddingVertical: 16 },
  emptyText: { fontSize: 12, color: '#64748B', fontWeight: '600', textAlign: 'center' },
  emptyInline: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  offersLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  offersLinkText: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.primary },
});
