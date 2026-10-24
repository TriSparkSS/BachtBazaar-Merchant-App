import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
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
import { deliveryTheme } from '../../../../helpers/deliveryTheme';
import { formatRupee } from '../../../../helpers/currency';
import { useAppContext } from '../../../../context/AppContext';
import { appAlert } from '../../../../services/dialogService';
import { DeliveryOrder, fetchDeliveryOrdersRequest } from '../../../../services/deliveryApi';
import {
  getDeliveryStatusColor,
  getDeliveryStatusLabel,
  isCancelledDeliveryOrder,
  isCompletedDeliveryOrder,
  isOutForDeliveryOrder,
  isPendingDeliveryOrder,
  isPreparingDeliveryOrder,
  resolveOrderAddress,
  resolveOrderCancelReason,
  resolveOrderCustomerName,
  resolveOrderCustomerPhone,
  resolveOrderDistance,
  resolveOrderEarnings,
  resolveOrderItemsLabel,
  resolveOrderNumber,
} from '../../../../helpers/deliveryUtils';

type FilterKey = 'all' | 'new' | 'preparing' | 'dispatch' | 'closed';

const FILTERS: { key: FilterKey; label: string; icon: string }[] = [
  { key: 'all', label: 'All', icon: 'view-list-outline' },
  { key: 'new', label: 'New', icon: 'bell-ring-outline' },
  { key: 'preparing', label: 'Preparing', icon: 'package-variant-closed' },
  { key: 'dispatch', label: 'On the way', icon: 'truck-fast-outline' },
  { key: 'closed', label: 'Past Orders', icon: 'history' },
];

const matchesFilter = (order: DeliveryOrder, filter: FilterKey) => {
  if (filter === 'all') return true;
  if (filter === 'new') return isPendingDeliveryOrder(order);
  if (filter === 'preparing') return isPreparingDeliveryOrder(order);
  if (filter === 'dispatch') return isOutForDeliveryOrder(order);
  if (filter === 'closed') return isCompletedDeliveryOrder(order);
  return true;
};

const DeliveryOrdersScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const [orders, setOrders] = useState<DeliveryOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');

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

  const stats = useMemo(
    () => ({
      new: orders.filter(isPendingDeliveryOrder).length,
      preparing: orders.filter(isPreparingDeliveryOrder).length,
      dispatch: orders.filter(isOutForDeliveryOrder).length,
      closed: orders.filter(isCompletedDeliveryOrder).length,
    }),
    [orders],
  );

  const filteredOrders = useMemo(
    () => orders.filter((order) => matchesFilter(order, activeFilter)),
    [orders, activeFilter],
  );

  const renderHeader = () => (
    <>
      <View style={styles.heroCard}>
        <View style={styles.heroIconWrap}>
          <MaterialCommunityIcons name="truck-delivery" size={26} color={deliveryTheme.primary} />
        </View>
        <View style={styles.heroBody}>
          <Text style={styles.heroTitle}>Delivery Dashboard</Text>
          <Text style={styles.heroSub}>Track, accept and fulfill customer orders in real time.</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={[styles.statCard, styles.statNew]}>
          <MaterialCommunityIcons name="bell-ring-outline" size={18} color="#B45309" />
          <Text style={styles.statValue}>{stats.new}</Text>
          <Text style={styles.statLabel}>New</Text>
        </View>
        <View style={[styles.statCard, styles.statPrep]}>
          <MaterialCommunityIcons name="package-variant-closed" size={18} color={deliveryTheme.primaryDark} />
          <Text style={styles.statValue}>{stats.preparing}</Text>
          <Text style={styles.statLabel}>Preparing</Text>
        </View>
        <View style={[styles.statCard, styles.statDispatch]}>
          <MaterialCommunityIcons name="truck-fast-outline" size={18} color={deliveryTheme.successDark} />
          <Text style={styles.statValue}>{stats.dispatch}</Text>
          <Text style={styles.statLabel}>On the way</Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        {FILTERS.map((filter) => {
          const selected = activeFilter === filter.key;
          return (
            <TouchableOpacity
              key={filter.key}
              style={[styles.filterChip, selected && styles.filterChipActive]}
              activeOpacity={0.85}
              onPress={() => setActiveFilter(filter.key)}
            >
              <MaterialCommunityIcons
                name={filter.icon as any}
                size={15}
                color={selected ? '#fff' : deliveryTheme.textMuted}
              />
              <Text style={[styles.filterChipText, selected && styles.filterChipTextActive]}>{filter.label}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </>
  );

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Delivery Requests" subtitle="Manage home delivery orders from customers" />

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
            const statusStyle = getDeliveryStatusColor(item.status);
            const phone = resolveOrderCustomerPhone(item);
            const isNew = isPendingDeliveryOrder(item);
            const isClosed = isCompletedDeliveryOrder(item);
            const cancelReason = resolveOrderCancelReason(item);
            return (
              <TouchableOpacity
                style={[styles.card, isNew && styles.cardNew, isClosed && isCancelledDeliveryOrder(item) && styles.cardCancelled]}
                activeOpacity={0.9}
                onPress={() => navigation.navigate('DeliveryOrderDetailScreen', { order: item })}
              >
                <View style={[styles.statusAccent, { backgroundColor: statusStyle.text }]} />

                <View style={styles.cardInner}>
                  <View style={styles.cardTop}>
                    <View style={styles.orderIdWrap}>
                      <View style={styles.orderIdIcon}>
                        <MaterialCommunityIcons name="receipt" size={14} color={deliveryTheme.primary} />
                      </View>
                      <Text style={styles.orderId}>#{resolveOrderNumber(item)}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
                      <Text style={[styles.statusText, { color: statusStyle.text }]}>
                        {getDeliveryStatusLabel(item.status)}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.customerRow}>
                    <View style={styles.avatarWrap}>
                      <MaterialCommunityIcons name="account" size={20} color={deliveryTheme.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.customerName}>{resolveOrderCustomerName(item)}</Text>
                      {phone ? <Text style={styles.customerPhone}>{phone}</Text> : null}
                    </View>
                    <View style={styles.chevronWrap}>
                      <MaterialCommunityIcons name="chevron-right" size={20} color={deliveryTheme.primary} />
                    </View>
                  </View>

                  <View style={styles.itemsBox}>
                    <MaterialCommunityIcons name="package-variant-closed" size={16} color={deliveryTheme.textMuted} />
                    <Text style={styles.itemsText} numberOfLines={2}>
                      {resolveOrderItemsLabel(item)}
                    </Text>
                  </View>

                <View style={styles.metaRow}>
                  <MaterialCommunityIcons name="map-marker-outline" size={14} color={deliveryTheme.textMuted} />
                  <Text style={styles.metaText} numberOfLines={1}>
                    {resolveOrderAddress(item)}
                  </Text>
                </View>

                {isCancelledDeliveryOrder(item) && cancelReason ? (
                  <View style={styles.cancelReasonBox}>
                    <MaterialCommunityIcons name="message-alert-outline" size={14} color={deliveryTheme.danger} />
                    <Text style={styles.cancelReasonText} numberOfLines={2}>
                      {cancelReason}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.priceRow}>
                    <View style={styles.priceLeft}>
                      {item.totalAmount != null ? (
                        <View style={styles.priceChip}>
                          <Text style={styles.priceChipLabel}>Order total</Text>
                          <Text style={styles.priceChipValue}>{formatRupee(item.totalAmount)}</Text>
                        </View>
                      ) : null}
                      {resolveOrderDistance(item) ? (
                        <View style={styles.distanceChip}>
                          <MaterialCommunityIcons name="map-marker-distance" size={12} color={deliveryTheme.textMuted} />
                          <Text style={styles.distanceText}>{resolveOrderDistance(item)}</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.earningsWrap}>
                      <Text style={styles.earningsLabel}>You earn</Text>
                      <Text style={styles.earnings}>{resolveOrderEarnings(item)}</Text>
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
  container: { flex: 1, backgroundColor: deliveryTheme.bg },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 14, paddingBottom: 28, gap: 12 },
  emptyList: { flexGrow: 1, padding: 14 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: deliveryTheme.primaryLight,
    borderRadius: deliveryTheme.cardRadius,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: 16,
    marginBottom: 12,
  },
  heroIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: deliveryTheme.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...deliveryTheme.shadow,
  },
  heroBody: { flex: 1, gap: 4 },
  heroTitle: { fontSize: 16, fontWeight: '800', color: deliveryTheme.text },
  heroSub: { fontSize: 12, color: deliveryTheme.textMuted, lineHeight: 18 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statCard: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    gap: 4,
    borderWidth: 1,
  },
  statNew: { backgroundColor: deliveryTheme.warningLight, borderColor: '#FDE68A' },
  statPrep: { backgroundColor: deliveryTheme.primaryLight, borderColor: '#BFDBFE' },
  statDispatch: { backgroundColor: deliveryTheme.successLight, borderColor: deliveryTheme.successBorder },
  statValue: { fontSize: 20, fontWeight: '800', color: deliveryTheme.text, marginTop: 2 },
  statLabel: { fontSize: 10, fontWeight: '700', color: deliveryTheme.textMuted, textTransform: 'uppercase' },
  filterRow: { gap: 8, paddingBottom: 14 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: deliveryTheme.surface,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
  },
  filterChipActive: { backgroundColor: deliveryTheme.primary, borderColor: deliveryTheme.primary },
  filterChipText: { fontSize: 13, fontWeight: '700', color: deliveryTheme.textMuted },
  filterChipTextActive: { color: '#fff' },
  emptyState: { alignItems: 'center', gap: 10, paddingVertical: 40, paddingHorizontal: 24 },
  emptyIconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: deliveryTheme.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: deliveryTheme.text },
  emptySub: { fontSize: 13, color: deliveryTheme.textMuted, textAlign: 'center', lineHeight: 20 },
  card: {
    flexDirection: 'row',
    backgroundColor: deliveryTheme.surface,
    borderRadius: deliveryTheme.cardRadius,
    borderWidth: 1,
    borderColor: deliveryTheme.border,
    overflow: 'hidden',
    ...deliveryTheme.shadow,
  },
  cardNew: { borderColor: '#FCD34D', backgroundColor: '#FFFBEB' },
  cardCancelled: { borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  statusAccent: { width: 4 },
  cardInner: { flex: 1, padding: 14, gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  orderIdWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  orderIdIcon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: deliveryTheme.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderId: { fontSize: 13, color: deliveryTheme.textMuted, fontWeight: '800' },
  statusBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  statusText: { fontSize: 11, fontWeight: '800' },
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatarWrap: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: deliveryTheme.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerName: { fontSize: 16, fontWeight: '800', color: deliveryTheme.text },
  customerPhone: { fontSize: 12, color: deliveryTheme.textMuted, marginTop: 2, fontWeight: '600' },
  chevronWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: deliveryTheme.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemsBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: deliveryTheme.bg,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: deliveryTheme.borderLight,
  },
  itemsText: { flex: 1, fontSize: 13, color: '#334155', lineHeight: 18, fontWeight: '600' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { flex: 1, fontSize: 12, color: deliveryTheme.textMuted },
  cancelReasonBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: deliveryTheme.dangerLight,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  cancelReasonText: { flex: 1, fontSize: 12, color: '#991B1B', fontWeight: '600', lineHeight: 17 },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: deliveryTheme.borderLight,
    paddingTop: 10,
    marginTop: 2,
  },
  priceLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  priceChip: { gap: 1 },
  priceChipLabel: { fontSize: 10, color: deliveryTheme.textMuted, fontWeight: '700', textTransform: 'uppercase' },
  priceChipValue: { fontSize: 15, fontWeight: '800', color: deliveryTheme.text },
  distanceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: deliveryTheme.bg,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  distanceText: { fontSize: 11, color: deliveryTheme.textMuted, fontWeight: '600' },
  earningsWrap: {
    alignItems: 'flex-end',
    backgroundColor: deliveryTheme.successLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: deliveryTheme.successBorder,
  },
  earningsLabel: { fontSize: 10, color: deliveryTheme.successDark, fontWeight: '700', textTransform: 'uppercase' },
  earnings: { fontSize: 16, fontWeight: '800', color: deliveryTheme.successDark },
});
