import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import { useBottomTabActive } from '../../../../navigation/MainStack/BottomStack/BottomTabContext';
import { useAppContext } from '../../../../context/AppContext';
import { colors } from '../../../../helpers/styles';
import { useBottomTabScrollPadding } from '../../../../helpers/safeArea';
import { appAlert } from '../../../../services/dialogService';
import { fetchMerchantOffersRequest, MerchantOffer } from '../../../../services/merchantApi';

const resolveOfferTypeLabel = (offerType: MerchantOffer['offer_type_id']) => {
  if (!offerType) return 'Offer';
  if (typeof offerType === 'string') return offerType;
  return offerType.label || offerType.value || offerType._id || 'Offer';
};

const formatEndsDate = (value?: string) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

type OfferTabKey = 'calendar' | 'banner' | 'offer' | 'expired';

const BannerScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const isTabActive = useBottomTabActive('BannerScreen');
  const bottomScrollPadding = useBottomTabScrollPadding();
  const hasOffersRef = useRef(false);
  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [offers, setOffers] = useState<MerchantOffer[]>([]);
  hasOffersRef.current = offers.length > 0;
  const [activeTab, setActiveTab] = useState<OfferTabKey>('calendar');

  const loadOffers = useCallback(async (isPullToRefresh = false) => {
    if (!authToken) {
      setIsLoading(false);
      return;
    }
    try {
      if (isPullToRefresh) {
        setRefreshing(true);
      } else if (!hasOffersRef.current) {
        setIsLoading(true);
      }
      const response = await fetchMerchantOffersRequest(authToken);
      setOffers(response?.data || []);
    } catch (error: any) {
      appAlert('Offers error', error?.message || 'Unable to load offers right now.');
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, [authToken]);

  useEffect(() => {
    if (!isTabActive) return;
    loadOffers();
  }, [isTabActive, loadOffers]);

  const filteredOffers = useMemo(() => {
    const now = new Date();
    const isExpired = (item: MerchantOffer) => {
      if (!item.end_date) return false;
      const end = new Date(item.end_date);
      return !Number.isNaN(end.getTime()) && end < now;
    };

    if (activeTab === 'expired') {
      return offers.filter(isExpired);
    }

    if (activeTab === 'calendar') {
      return offers.filter((item) => (item.display_type || '').toLowerCase() === 'calendar' && !isExpired(item));
    }

    if (activeTab === 'banner') {
      return offers.filter((item) => (item.display_type || '').toLowerCase() === 'banner' && !isExpired(item));
    }

    return offers.filter((item) => {
      const displayType = (item.display_type || '').toLowerCase();
      return displayType !== 'calendar' && displayType !== 'banner' && !isExpired(item);
    });
  }, [offers, activeTab]);

  const tabs: Array<{ key: OfferTabKey; label: string }> = [
    { key: 'calendar', label: 'Calendar' },
    { key: 'banner', label: 'Banner' },
    { key: 'offer', label: 'Offer' },
    { key: 'expired', label: 'Expire Banners' },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Offer Manager</Text>
          <Text style={styles.subTitle}>Manage all campaign types from one place</Text>
        </View>
        <View style={styles.countBadge}>
          <Text style={styles.countText}>{filteredOffers.length}</Text>
        </View>
      </View>

      <View style={styles.tabRow}>
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabBtn, active && styles.tabBtnActive]}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {isLoading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={colors.orange} />
        </View>
      ) : (
        <FlatList
          data={filteredOffers}
          keyExtractor={(item) => item._id}
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomScrollPadding }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadOffers(true)} />}
          ListEmptyComponent={<Text style={styles.emptyText}>No campaigns in this section.</Text>}
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.9}
              style={styles.card}
              onPress={() => navigation.navigate('BannerDetailScreen', { banner: item })}
            >
              {item.thumbnail ? (
                <Image source={{ uri: item.thumbnail.startsWith('http') ? item.thumbnail : `https://bachatbazaar.tech${item.thumbnail}` }} style={styles.bannerImage} />
              ) : (
                <View style={[styles.bannerImage, styles.bannerPlaceholder]}>
                  <MaterialCommunityIcons name="image-outline" size={32} color="#94A3B8" />
                </View>
              )}
              <View style={styles.cardBody}>
                <Text style={styles.offerTitle} numberOfLines={1}>{item.title || 'Untitled Offer'}</Text>
                <Text style={styles.offerDescription} numberOfLines={2}>{item.description || 'No description available.'}</Text>
                <View style={styles.metaRow}>
                  <View style={styles.metaPill}>
                    <MaterialCommunityIcons name="tag-outline" size={13} color={colors.orange} />
                    <Text style={styles.metaText}>{resolveOfferTypeLabel(item.offer_type_id)}</Text>
                  </View>
                  <View style={styles.metaPill}>
                    <MaterialCommunityIcons name="percent-outline" size={13} color="#059669" />
                    <Text style={styles.metaText}>{item.discount_percentage || 0}%</Text>
                  </View>
                  <View style={styles.metaPill}>
                    <MaterialCommunityIcons name="calendar-range" size={13} color="#2563EB" />
                    <Text style={styles.metaText}>{(item.display_type || 'calendar').toUpperCase()}</Text>
                  </View>
                  {item.end_date ? (
                    <View style={styles.metaPill}>
                      <MaterialCommunityIcons name="clock-outline" size={13} color="#7C3AED" />
                      <Text style={styles.metaText}>Ends {formatEndsDate(item.end_date)}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
};

export default BannerScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FB',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  subTitle: {
    marginTop: 2,
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  countBadge: {
    minWidth: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  countText: {
    fontSize: 14,
    color: '#1D4ED8',
    fontWeight: '800',
  },
  tabRow: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tabBtn: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  tabBtnTextActive: {
    color: '#FFFFFF',
  },
  loadingWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 120,
    gap: 12,
  },
  emptyText: {
    textAlign: 'center',
    color: '#64748B',
    marginTop: 28,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bannerImage: {
    width: '100%',
    height: 172,
    backgroundColor: '#E2E8F0',
  },
  bannerPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    padding: 12,
    gap: 8,
  },
  offerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  offerDescription: {
    fontSize: 13,
    lineHeight: 18,
    color: '#64748B',
  },
  metaRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metaText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
});
