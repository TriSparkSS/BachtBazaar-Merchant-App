import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { deliveryTheme } from '../../../../helpers/deliveryTheme';
import { formatRupee } from '../../../../helpers/currency';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { DeliveryOrder, fetchDeliveryOrdersRequest } from '../../../../services/deliveryApi';
import {
  getDeliveryStatusLabel,
  isCompletedDeliveryOrder,
  isOutForDeliveryOrder,
  isPendingDeliveryOrder,
  isPreparingDeliveryOrder,
  resolveOrderAddress,
  resolveOrderCustomerName,
  resolveOrderCustomerPhone,
  resolveOrderDistance,
  resolveOrderEarnings,
  resolveOrderItems,
  resolveOrderItemsLabel,
  resolveOrderNumber,
} from '../../../../helpers/deliveryUtils';

type FilterKey = 'all' | 'new' | 'active' | 'done';

const FILTERS: { key: FilterKey; label: string; badge: string }[] = [
  { key: 'all', label: 'All', badge: '#2F5BEA' },
  { key: 'new', label: 'New', badge: '#EF4444' },
  { key: 'active', label: 'Preparing', badge: '#F59E0B' },
  { key: 'done', label: 'Assigned', badge: '#22C55E' },
];

const matchesFilter = (order: DeliveryOrder, filter: FilterKey) => {
  if (filter === 'all') return true;
  if (filter === 'new') return isPendingDeliveryOrder(order);
  if (filter === 'active') return isPreparingDeliveryOrder(order) || isOutForDeliveryOrder(order);
  if (filter === 'done') return isCompletedDeliveryOrder(order);
  return true;
};

const timeAgo = (value?: string) => {
  if (!value) return '';
  const diff = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(diff) || diff < 0) return '';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.floor(hrs / 24)} day ago`;
};

const DeliveryOrdersScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [search, setSearch] = useState('');

  const loadOrders = useCallback(
    async (isPullToRefresh = false) => {
      if (!authToken) {
        setIsLoading(false);
        return;
      }
      try {
        if (isPullToRefresh) setRefreshing(true);
        else setIsLoading(true);
        const response = await fetchDeliveryOrdersRequest(authToken);
        setOrders(response.data || []);
      } catch (error: any) {
        appAlert('Delivery orders', error?.message || 'Unable to load delivery requests.');
        setOrders([]);
      } finally {
        setIsLoading(false);
        setRefreshing(false);
      }
    },
    [authToken],
  );

  useFocusEffect(
    useCallback(() => {
      loadOrders();
    }, [loadOrders]),
  );

  const filterCounts = useMemo(
    () => ({
      all: orders.length,
      new: orders.filter(isPendingDeliveryOrder).length,
      active: orders.filter((order) => isPreparingDeliveryOrder(order) || isOutForDeliveryOrder(order)).length,
      done: orders.filter(isCompletedDeliveryOrder).length,
    }),
    [orders],
  );

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (!matchesFilter(order, activeFilter)) return false;
      if (!query) return true;
      const haystack = [
        resolveOrderCustomerName(order),
        resolveOrderNumber(order),
        resolveOrderItemsLabel(order),
        resolveOrderAddress(order),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [orders, activeFilter, search]);

  const openOrder = (order: DeliveryOrder) => navigation.navigate('DeliveryOrderDetailScreen', { order });

  const renderHeader = () => (
    <View>
      <View style={styles.searchBox}>
        <MaterialCommunityIcons name="magnify" size={20} color="#94A3B8" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search orders"
          placeholderTextColor="#94A3B8"
          value={search}
          onChangeText={setSearch}
        />
      </View>
      <View style={styles.chips}>
        {FILTERS.map((filter) => {
          const selected = activeFilter === filter.key;
          return (
            <TouchableOpacity
              key={filter.key}
              style={[styles.chip, selected && styles.chipActive]}
              activeOpacity={0.85}
              onPress={() => setActiveFilter(filter.key)}
            >
              <Text style={[styles.chipText, selected && styles.chipTextActive]}>{filter.label}</Text>
              <View style={[styles.countBadge, { backgroundColor: selected ? '#fff' : filter.badge }]}>
                <Text style={[styles.countText, { color: selected ? filter.badge : '#fff' }]}>
                  {filterCounts[filter.key]}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Delivery Requests" subtitle="Manage and assign delivery orders" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredOrders}
          keyExtractor={(item) => item._id}
          contentContainerStyle={filteredOrders.length === 0 ? styles.emptyList : styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadOrders(true)} colors={[colors.primary]} />
          }
          ListHeaderComponent={renderHeader}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <View style={styles.emptyIconWrap}>
                <MaterialCommunityIcons name="truck-delivery-outline" size={44} color={deliveryTheme.primary} />
              </View>
              <Text style={styles.emptyTitle}>
                {activeFilter === 'all' ? 'No delivery requests yet' : 'No orders in this category'}
              </Text>
              <Text style={styles.emptySub}>
                {activeFilter === 'all'
                  ? 'New customer delivery requests will appear here when orders come in.'
                  : 'Try another filter or pull down to refresh.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isNew = isPendingDeliveryOrder(item);
            const preparing = isPreparingDeliveryOrder(item);
            const accent = isNew ? '#EF4444' : preparing ? '#F59E0B' : '#22C55E';
            const phone = resolveOrderCustomerPhone(item);
            const items = resolveOrderItems(item);
            const ago = timeAgo(item.createdAt);
            return (
              <TouchableOpacity style={styles.card} activeOpacity={0.9} onPress={() => openOrder(item)}>
                <View style={[styles.accent, { backgroundColor: accent }]} />
                <View style={styles.cardBody}>
                  <View style={styles.cardTop}>
                    <Text style={styles.orderId}>#{resolveOrderNumber(item)}</Text>
                    <Text style={[styles.statusText, { color: accent }]}>
                      {getDeliveryStatusLabel(item.status)}
                      {ago ? `  ·  ${ago}` : ''}
                    </Text>
                  </View>

                  <View style={styles.customerRow}>
                    <View style={styles.avatar}>
                      <MaterialCommunityIcons name="account" size={14} color="#2F5BEA" />
                    </View>
                    <View style={styles.menuBody}>
                      <Text style={styles.customerName}>{resolveOrderCustomerName(item)}</Text>
                      {phone ? <Text style={styles.phone}>{phone}</Text> : null}
                    </View>
                    <MaterialCommunityIcons name="phone-outline" size={14} color="#2F5BEA" />
                    <MaterialCommunityIcons name="navigation-variant-outline" size={14} color="#2F5BEA" />
                  </View>

                  <View style={styles.itemRow}>
                    <MaterialCommunityIcons name="shopping-outline" size={13} color="#64748B" />
                    <Text style={styles.itemsText} numberOfLines={1}>{resolveOrderItemsLabel(item)}</Text>
                    <Text style={styles.viewAll}>View all ({items.length || 0})</Text>
                  </View>

                  <View style={styles.addressRow}>
                    <MaterialCommunityIcons name="map-marker-outline" size={13} color="#64748B" />
                    <Text style={styles.addressText} numberOfLines={1}>
                      {resolveOrderAddress(item)}{resolveOrderDistance(item) ? `  ·  ${resolveOrderDistance(item)}` : ''}
                    </Text>
                  </View>

                  <View style={styles.footerRow}>
                    <View style={styles.footerCol}>
                      <Text style={styles.footerLabel}>Order Total</Text>
                      <Text style={styles.footerValue}>{formatRupee(item.totalAmount ?? 0)}</Text>
                    </View>
                    <View style={styles.footerCol}>
                      <Text style={styles.footerLabel}>Delivery Fee</Text>
                      <Text style={styles.footerValue}>{resolveOrderEarnings(item)}</Text>
                    </View>
                    <View style={styles.earnBox}>
                      <Text style={styles.earnLabel}>You Earn</Text>
                      <Text style={styles.earnValue}>{resolveOrderEarnings(item)}</Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </ScreenSafeArea>
  );
};

export default DeliveryOrdersScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F8FA' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 12, paddingBottom: 20, gap: 8 },
  emptyList: { flexGrow: 1, padding: 12 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8EDF5',
    paddingHorizontal: 10,
    minHeight: 36,
    marginBottom: 6,
  },
  searchInput: { flex: 1, fontSize: 12, color: '#0F172A', fontWeight: '600', paddingVertical: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 2 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff',
    borderRadius: 999,
    paddingLeft: 8,
    paddingRight: 4,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#E8EDF5',
  },
  chipActive: { backgroundColor: '#2F5BEA', borderColor: '#2F5BEA' },
  chipText: { fontSize: 11, fontWeight: '700', color: '#475569' },
  chipTextActive: { color: '#fff' },
  countBadge: { minWidth: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  countText: { fontSize: 10, fontWeight: '800' },
  emptyState: { alignItems: 'center', gap: 10, paddingVertical: 40, paddingHorizontal: 24 },
  emptyIconWrap: {
    width: 88, height: 88, borderRadius: 44, backgroundColor: '#E8F0FF', alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  emptySub: { fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 20 },
  card: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1,
  },
  accent: { width: 3 },
  cardBody: { flex: 1, padding: 10, gap: 6 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  orderId: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
  statusText: { fontSize: 10, fontWeight: '800' },
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatar: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#E8F0FF', alignItems: 'center', justifyContent: 'center' },
  menuBody: { flex: 1 },
  customerName: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  phone: { fontSize: 11, color: '#64748B', marginTop: 1 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  itemsText: { flex: 1, fontSize: 11, color: '#64748B', fontWeight: '600' },
  viewAll: { fontSize: 11, fontWeight: '800', color: '#2F5BEA' },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  addressText: { flex: 1, fontSize: 11, color: '#64748B' },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footerCol: { flex: 1, gap: 1 },
  footerLabel: { fontSize: 9, color: '#94A3B8', fontWeight: '700' },
  footerValue: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
  earnBox: { backgroundColor: '#DCFCE7', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, alignItems: 'flex-end' },
  earnLabel: { fontSize: 9, color: '#15803D', fontWeight: '700' },
  earnValue: { fontSize: 12, fontWeight: '800', color: '#15803D' },
});
