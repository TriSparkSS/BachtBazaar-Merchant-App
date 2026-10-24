import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import MerchantBlueTick from '../../../../components/MerchantBlueTick';
import { colors } from '../../../../helpers/styles';
import { formatRupee } from '../../../../helpers/currency';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import {
  fetchMerchantBidHistoryRequest,
  fetchUserRequestsRequest,
  MerchantBidHistoryRecord,
  UserRequestRecord,
  UserRequestShopDetails,
} from '../../../../services/merchantApi';
import { formatCountdown, formatDistance, getBidStatusStyle } from './userRequests/userRequestUtils';
import { resolveCatalogKind } from '../Home/offerFlow/merchantItemMode';
import type { CatalogPickerResult } from '../Home/offerFlow/OfferCatalogPickerScreen';

type TabKey = 'active' | 'history';

const PRO_TIPS = [
  'Respond within 2 minutes for 3x better conversion',
  'Include freebies to stand out from competitors',
  'Price within 5% of market rate for best results',
];

const formatSubmittedAt = (value?: string) => {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const RequestCard = ({
  item,
  countdown,
  catalogAddLabel,
  onPress,
  onAddCatalog,
}: {
  item: UserRequestRecord;
  countdown: string;
  catalogAddLabel: string;
  onPress: () => void;
  onAddCatalog: () => void;
}) => {
  const distanceLabel = formatDistance(item.distanceKm);
  const beatHint =
    item.beatByAmount != null && item.beatByAmount > 0
      ? `Beat by ${formatRupee(item.beatByAmount)} to win`
      : item.currentBestOffer != null
        ? 'Submit a competitive price to win'
        : 'Be the first merchant to respond';

  return (
    <View style={styles.card}>
      <View style={styles.cardTopRow}>
        <Text style={styles.productName} numberOfLines={2}>
          {item.productName}
        </Text>
        <View style={styles.timerPill}>
          <MaterialCommunityIcons name="clock-outline" size={14} color="#B45309" />
          <Text style={styles.timerText}>{countdown}</Text>
        </View>
      </View>

      {!!item.categoryLabel && <Text style={styles.categoryLabel}>{item.categoryLabel}</Text>}

      {!!item.description && (
        <Text style={styles.requestDescription} numberOfLines={2}>
          {item.description}
        </Text>
      )}

      {!!item.customerName && (
        <View style={styles.customerRow}>
          <MaterialCommunityIcons name="account-outline" size={15} color="#64748B" />
          <Text style={styles.customerText}>{item.customerName}</Text>
        </View>
      )}

      {!!item.location && (
        <View style={styles.locationRow}>
          <MaterialCommunityIcons name="map-marker-outline" size={16} color={colors.primaryDark} />
          <Text style={styles.locationText}>
            {item.formattedAddress || item.location}
            {distanceLabel ? ` • ${distanceLabel}` : ''}
          </Text>
        </View>
      )}

      <View style={styles.priceGrid}>
        <View style={styles.priceCell}>
          <Text style={styles.priceLabel}>Market Price</Text>
          <Text style={styles.priceValue}>{formatRupee(item.marketPrice ?? 0)}</Text>
        </View>
        <View style={styles.priceCell}>
          <Text style={styles.priceLabel}>Customer Budget</Text>
          <Text style={[styles.priceValue, styles.budgetValue]}>{formatRupee(item.customerBudget ?? 0)}</Text>
        </View>
        <View style={styles.priceCell}>
          <Text style={styles.priceLabel}>Current Best Offer</Text>
          <Text style={[styles.priceValue, styles.bestOfferValue]}>
            {item.currentBestOffer != null ? formatRupee(item.currentBestOffer) : '—'}
          </Text>
        </View>
      </View>

      <View style={styles.tagRow}>
        <View style={styles.urgencyTag}>
          <Text style={styles.urgencyTagText}>{item.timeframe || item.urgencyLabel || 'Flexible'}</Text>
        </View>
        <View style={styles.offerCountTag}>
          <Text style={styles.offerCountText}>{item.offerCount || 0} bids</Text>
        </View>
        {!!item.status && (
          <View style={styles.offerCountTag}>
            <Text style={styles.offerCountText}>{item.status}</Text>
          </View>
        )}
      </View>

      <View style={styles.beatHintBox}>
        <MaterialCommunityIcons name="lightning-bolt" size={16} color={colors.primaryDark} />
        <Text style={styles.beatHintText}>{beatHint}</Text>
      </View>

      <View style={styles.requestActions}>
        <TouchableOpacity style={styles.addCatalogBtn} onPress={onAddCatalog} activeOpacity={0.9}>
          <MaterialCommunityIcons name="package-variant-closed" size={16} color={colors.primaryDark} />
          <Text style={styles.addCatalogBtnText}>{catalogAddLabel}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.submitBtn} onPress={onPress} activeOpacity={0.9}>
          <Text style={styles.submitBtnText}>Submit Offer</Text>
          <MaterialCommunityIcons name="arrow-right" size={18} color={colors.white} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const BidHistoryCard = ({ item, onPress }: { item: MerchantBidHistoryRecord; onPress: () => void }) => {
  const statusStyle = getBidStatusStyle(item.status);

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.9}>
      <View style={styles.cardTopRow}>
        <Text style={styles.productName} numberOfLines={2}>
          {item.requestTitle}
        </Text>
        <View style={[styles.statusPill, { backgroundColor: statusStyle.bg }]}>
          <Text style={[styles.statusPillText, { color: statusStyle.text }]}>
            {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
          </Text>
        </View>
      </View>

      {!!item.categoryLabel && <Text style={styles.categoryLabel}>{item.categoryLabel}</Text>}

      <View style={styles.historyPriceRow}>
        <View style={styles.historyPriceBlock}>
          <Text style={styles.priceLabel}>Your Offer</Text>
          <Text style={styles.historyOfferPrice}>{formatRupee(item.offerPrice)}</Text>
        </View>
        <View style={styles.historyPriceBlock}>
          <Text style={styles.priceLabel}>Customer Budget</Text>
          <Text style={[styles.priceValue, styles.budgetValue]}>
            {item.requestBudget != null ? formatRupee(item.requestBudget) : '—'}
          </Text>
        </View>
      </View>

      {!!item.requestTimeframe && (
        <View style={styles.historyMetaRow}>
          <MaterialCommunityIcons name="clock-outline" size={15} color="#64748B" />
          <Text style={styles.historyMetaText}>{item.requestTimeframe}</Text>
        </View>
      )}

      {!!item.additionalOfferNotes?.trim() && (
        <Text style={styles.historyNotes} numberOfLines={2}>
          {item.additionalOfferNotes.trim()}
        </Text>
      )}

      <View style={styles.historyFooter}>
        <Text style={styles.historyDate}>Submitted {formatSubmittedAt(item.createdAt)}</Text>
        <MaterialCommunityIcons name="chevron-right" size={20} color="#94A3B8" />
      </View>
    </TouchableOpacity>
  );
};

const UserRequestsListScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken, merchant, merchantProfileSnapshot, shopDraft } = useAppContext();
  const catalogKind = resolveCatalogKind(shopDraft);
  const catalogAddLabel = catalogKind === 'service' ? 'Select Service' : 'Select Product';
  const [activeTab, setActiveTab] = useState<TabKey>('active');
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [requests, setRequests] = useState<UserRequestRecord[]>([]);
  const [bidHistory, setBidHistory] = useState<MerchantBidHistoryRecord[]>([]);
  const [listShopDetails, setListShopDetails] = useState<UserRequestShopDetails | undefined>();
  const [searchRadius, setSearchRadius] = useState<string | undefined>();
  const [tick, setTick] = useState(0);

  const merchantName = String(merchant?.name || merchantProfileSnapshot?.name || 'Merchant');
  const storeName = String(
    listShopDetails?.shopName ||
      merchantProfileSnapshot?.shop?.shopName ||
      merchantProfileSnapshot?.shop?.name ||
      merchantProfileSnapshot?.merchantShop?.shopName ||
      'Your Store',
  );
  const storeCity = String(listShopDetails?.city || merchantProfileSnapshot?.shop?.city || '');

  const loadActiveRequests = useCallback(async () => {
    if (!authToken) {
      return;
    }
    const response = await fetchUserRequestsRequest(authToken);
    setRequests(response.requests || []);
    setListShopDetails(response.shopDetails);
    setSearchRadius(response.searchRadius);
  }, [authToken]);

  const loadBidHistory = useCallback(async () => {
    if (!authToken) {
      return;
    }
    const response = await fetchMerchantBidHistoryRequest(authToken);
    setBidHistory(response.bids || []);
  }, [authToken]);

  const loadData = useCallback(
    async (isPullToRefresh = false) => {
      if (!authToken) {
        setIsLoading(false);
        return;
      }

      try {
        if (isPullToRefresh) {
          setRefreshing(true);
        } else {
          setIsLoading(true);
        }
        await Promise.all([loadActiveRequests(), loadBidHistory()]);
      } catch (error: any) {
        appAlert('User requests', error?.message || 'Unable to load user requests right now.');
      } finally {
        setIsLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, loadActiveRequests, loadBidHistory],
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData]),
  );

  useEffect(() => {
    const interval = setInterval(() => setTick((value) => value + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const activeCount = useMemo(
    () => requests.filter((item) => !item.status || ['active', 'open', 'pending'].includes(item.status.toLowerCase())).length,
    [requests],
  );

  const renderTabs = () => (
    <View style={styles.tabRow}>
      <TouchableOpacity
        style={[styles.tabBtn, activeTab === 'active' && styles.tabBtnActive]}
        onPress={() => setActiveTab('active')}
        activeOpacity={0.85}
      >
        <Text style={[styles.tabBtnText, activeTab === 'active' && styles.tabBtnTextActive]}>Active Requests</Text>
        {activeCount > 0 ? (
          <View style={styles.tabBadge}>
            <Text style={styles.tabBadgeText}>{activeCount}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.tabBtn, activeTab === 'history' && styles.tabBtnActive]}
        onPress={() => setActiveTab('history')}
        activeOpacity={0.85}
      >
        <Text style={[styles.tabBtnText, activeTab === 'history' && styles.tabBtnTextActive]}>Bid History</Text>
        {bidHistory.length > 0 ? (
          <View style={[styles.tabBadge, styles.tabBadgeMuted]}>
            <Text style={[styles.tabBadgeText, styles.tabBadgeTextMuted]}>{bidHistory.length}</Text>
          </View>
        ) : null}
      </TouchableOpacity>
    </View>
  );

  const renderHeader = () => (
    <View style={styles.headerBlock}>
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={styles.heroAvatar}>
            <MaterialCommunityIcons name="storefront-outline" size={28} color={colors.primary} />
          </View>
          <View style={styles.heroInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.heroName}>{merchantName}</Text>
              <MerchantBlueTick size={16} />
            </View>
            <Text style={styles.heroStore}>
              {storeName}
              {storeCity ? ` • ${storeCity}` : ''}
            </Text>
            {searchRadius ? <Text style={styles.heroRadius}>Search radius: {searchRadius}</Text> : null}
          </View>
          <View style={styles.heroBadge}>
            <MaterialCommunityIcons name="bell-outline" size={18} color={colors.primaryDark} />
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{activeCount}</Text>
            <Text style={styles.statLabel}>Active Requests</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{bidHistory.length}</Text>
            <Text style={styles.statLabel}>Bids Submitted</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>95%</Text>
            <Text style={styles.statLabel}>Response Rate</Text>
          </View>
        </View>
      </View>

      {renderTabs()}

      {activeTab === 'active' && activeCount > 0 ? (
        <View style={styles.alertBanner}>
          <MaterialCommunityIcons name="map-marker-radius" size={18} color="#BE123C" />
          <Text style={styles.alertBannerText}>
            {activeCount} New Request{activeCount === 1 ? '' : 's'} Nearby! Quick response = Better ranking
          </Text>
        </View>
      ) : null}

      <Text style={styles.sectionTitle}>{activeTab === 'active' ? 'Active Requests' : 'Your Bid History'}</Text>
    </View>
  );

  const renderFooter = () =>
    activeTab === 'active' ? (
      <View style={styles.tipsCard}>
        <View style={styles.tipsHeader}>
          <MaterialCommunityIcons name="lightbulb-on-outline" size={18} color={colors.primaryDark} />
          <Text style={styles.tipsTitle}>Pro Tips to Win More Deals</Text>
        </View>
        {PRO_TIPS.map((tip) => (
          <View key={tip} style={styles.tipRow}>
            <MaterialCommunityIcons name="check-circle" size={16} color="#16A34A" />
            <Text style={styles.tipText}>{tip}</Text>
          </View>
        ))}
      </View>
    ) : null;

  const listData = activeTab === 'active' ? requests : bidHistory;

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="User Requests" subtitle="Respond to nearby customer requests" />

      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={listData as any[]}
          keyExtractor={(item, index) => item._id || `${activeTab}-${index}`}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} />}
          ListHeaderComponent={renderHeader}
          ListFooterComponent={renderFooter}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {activeTab === 'active' ? 'No user requests right now.' : 'No bid history yet.'}
            </Text>
          }
          extraData={`${tick}-${activeTab}`}
          renderItem={({ item }) =>
            activeTab === 'active' ? (
              <RequestCard
                item={item as UserRequestRecord}
                countdown={formatCountdown((item as UserRequestRecord).expiresAt)}
                catalogAddLabel={catalogAddLabel}
                onPress={() => navigation.navigate('SubmitUserRequestOfferScreen', { request: item })}
                onAddCatalog={() =>
                  navigation.navigate('OfferCatalogPickerScreen', {
                    catalogType: catalogKind,
                    title: catalogKind === 'service' ? 'Select Service' : 'Select Product',
                    onSelect: (result: CatalogPickerResult) => {
                      navigation.navigate('SubmitUserRequestOfferScreen', {
                        request: item,
                        selectedCatalog: result,
                      });
                    },
                  })
                }
              />
            ) : (
              <BidHistoryCard
                item={item as MerchantBidHistoryRecord}
                onPress={() => navigation.navigate('MerchantBidHistoryDetailScreen', { bid: item })}
              />
            )
          }
        />
      )}
    </ScreenSafeArea>
  );
};

export default UserRequestsListScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FA' },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 14 },
  headerBlock: { paddingTop: 8, gap: 14, marginBottom: 4 },
  heroCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E8EDF4',
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  heroAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.pastelBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heroName: { flexShrink: 1, fontSize: 16, fontWeight: '800', color: colors.darkblue },
  heroStore: { fontSize: 12, color: '#64748B', marginTop: 2 },
  heroBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.pastelBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  statValue: { fontSize: 18, fontWeight: '800', color: colors.primaryDark },
  statLabel: { fontSize: 10, color: '#64748B', marginTop: 4, textAlign: 'center', fontWeight: '600' },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  tabBtnActive: { backgroundColor: colors.pastelBlue },
  tabBtnText: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  tabBtnTextActive: { color: colors.primaryDark },
  tabBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  tabBadgeMuted: { backgroundColor: '#E2E8F0' },
  tabBadgeText: { fontSize: 11, fontWeight: '800', color: colors.white },
  tabBadgeTextMuted: { color: '#475569' },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF1F2',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  alertBannerText: { flex: 1, fontSize: 13, fontWeight: '700', color: '#BE123C', lineHeight: 18 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: colors.darkblue },
  card: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, marginBottom: 10 },
  productName: { flex: 1, fontSize: 17, fontWeight: '800', color: colors.darkblue, lineHeight: 22 },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.pastelYellow,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  timerText: { fontSize: 12, fontWeight: '800', color: '#B45309' },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  categoryLabel: { fontSize: 12, color: colors.primaryDark, fontWeight: '700', marginBottom: 8 },
  requestDescription: { fontSize: 13, color: '#475569', lineHeight: 18, marginBottom: 10 },
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  customerText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  locationRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginBottom: 14 },
  locationText: { flex: 1, fontSize: 13, color: '#64748B', fontWeight: '600', lineHeight: 18 },
  heroRadius: { fontSize: 11, color: '#94A3B8', marginTop: 4, fontWeight: '600' },
  priceGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
  },
  priceCell: { flex: 1 },
  priceLabel: { fontSize: 10, color: '#64748B', fontWeight: '600', marginBottom: 4 },
  priceValue: { fontSize: 13, fontWeight: '800', color: colors.darkblue },
  budgetValue: { color: colors.primaryDark },
  bestOfferValue: { color: '#16A34A' },
  historyPriceRow: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  historyPriceBlock: { flex: 1 },
  historyOfferPrice: { fontSize: 18, fontWeight: '800', color: colors.primaryDark },
  historyMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  historyMetaText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  historyNotes: { fontSize: 13, color: '#475569', lineHeight: 18, marginBottom: 8 },
  historyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  historyDate: { fontSize: 12, color: '#94A3B8', fontWeight: '600' },
  tagRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  urgencyTag: {
    backgroundColor: colors.pastelBlue,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  urgencyTagText: { fontSize: 11, fontWeight: '700', color: colors.primaryDark },
  offerCountTag: {
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  offerCountText: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  beatHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.pastelBlue,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  beatHintText: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  requestActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addCatalogBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    paddingVertical: 13,
  },
  addCatalogBtnText: { color: colors.primaryDark, fontSize: 13, fontWeight: '800' },
  submitBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
  },
  submitBtnText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  emptyText: { marginTop: 24, textAlign: 'center', color: '#6B7280' },
  tipsCard: {
    marginTop: 8,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E8EDF4',
    gap: 10,
  },
  tipsHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  tipsTitle: { fontSize: 15, fontWeight: '800', color: colors.darkblue },
  tipRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  tipText: { flex: 1, fontSize: 13, color: '#64748B', lineHeight: 18 },
});
