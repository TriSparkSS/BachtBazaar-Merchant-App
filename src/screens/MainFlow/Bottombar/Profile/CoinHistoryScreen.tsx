import React, { useCallback, useState } from 'react';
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
import { useAppContext } from '../../../../context/AppContext';
import {
  formatCoinDateShort,
  getCoinSourceIcon,
  getCoinSourceLabel,
  getCoinTypeColor,
  getCoinTypeLabel,
  getSignedCoinAmount,
} from '../../../../helpers/coinUtils';
import { appAlert } from '../../../../services/dialogService';
import {
  CoinHistoryPagination,
  CoinTransaction,
  fetchCoinHistoryRequest,
} from '../../../../services/coinApi';

const PAGE_SIZE = 10;

const CoinHistoryScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const [history, setHistory] = useState<CoinTransaction[]>([]);
  const [pagination, setPagination] = useState<CoinHistoryPagination | null>(null);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadHistory = useCallback(
    async (targetPage = 1, append = false, isPullToRefresh = false) => {
      if (!authToken) {
        setHistory([]);
        setIsLoading(false);
        return;
      }

      try {
        if (isPullToRefresh) setRefreshing(true);
        else if (append) setIsLoadingMore(true);
        else setIsLoading(true);

        const response = await fetchCoinHistoryRequest(authToken, targetPage, PAGE_SIZE);
        const rows = response.data || [];
        setPagination(response.pagination || null);
        setPage(targetPage);
        setHistory((prev) => (append ? [...prev, ...rows] : rows));
      } catch (error: any) {
        appAlert('Coin history', error?.message || 'Unable to load transaction history.');
        if (!append) setHistory([]);
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
        setRefreshing(false);
      }
    },
    [authToken],
  );

  useFocusEffect(
    useCallback(() => {
      loadHistory(1, false);
    }, [loadHistory]),
  );

  const canLoadMore = pagination ? page < pagination.totalPages : false;

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Coin History" subtitle="All earned and spent transactions" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color="#CA8A04" />
        </View>
      ) : (
        <FlatList
          data={history}
          keyExtractor={(item) => item._id}
          contentContainerStyle={history.length ? styles.listContent : styles.emptyList}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadHistory(1, false, true)} colors={['#CA8A04']} />
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="history" size={40} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No transactions yet</Text>
              <Text style={styles.emptySub}>Your coin activity will appear here.</Text>
            </View>
          }
          ListFooterComponent={
            canLoadMore ? (
              <TouchableOpacity
                style={styles.loadMoreBtn}
                activeOpacity={0.85}
                disabled={isLoadingMore}
                onPress={() => loadHistory(page + 1, true)}
              >
                {isLoadingMore ? (
                  <ActivityIndicator size="small" color="#2563EB" />
                ) : (
                  <Text style={styles.loadMoreText}>Load More</Text>
                )}
              </TouchableOpacity>
            ) : null
          }
          renderItem={({ item }) => {
            const typeStyle = getCoinTypeColor(item.type);
            return (
              <TouchableOpacity
                style={styles.historyRow}
                activeOpacity={0.85}
                onPress={() => navigation.navigate('CoinTransactionDetailScreen', { transactionId: item._id })}
              >
                <View style={[styles.historyIcon, { backgroundColor: typeStyle.bg }]}>
                  <MaterialCommunityIcons
                    name={getCoinSourceIcon(item.source) as any}
                    size={18}
                    color={typeStyle.text}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyTitle}>{getCoinSourceLabel(item.source)}</Text>
                  <Text style={styles.historyDesc} numberOfLines={1}>
                    {item.description || getCoinTypeLabel(item.type)}
                  </Text>
                  <Text style={styles.historySub}>{formatCoinDateShort(item.createdAt)}</Text>
                </View>
                <View style={styles.historyRight}>
                  <Text style={[styles.historyAmount, { color: typeStyle.text }]}>
                    {getSignedCoinAmount(item.type, item.amount)}
                  </Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={20} color="#CBD5E1" />
              </TouchableOpacity>
            );
          }}
        />
      )}
    </ScreenSafeArea>
  );
};

export default CoinHistoryScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 14, paddingBottom: 24, gap: 8 },
  emptyList: { flexGrow: 1, padding: 14 },
  emptyWrap: { alignItems: 'center', gap: 8, paddingVertical: 48 },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  emptySub: { fontSize: 13, color: '#64748B' },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 8,
  },
  historyIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  historyDesc: { fontSize: 11, color: '#64748B', marginTop: 2 },
  historySub: { fontSize: 11, color: '#94A3B8', marginTop: 2 },
  historyRight: { alignItems: 'flex-end' },
  historyAmount: { fontSize: 14, fontWeight: '800' },
  loadMoreBtn: {
    marginTop: 4,
    marginBottom: 12,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
  },
  loadMoreText: { fontSize: 14, fontWeight: '700', color: '#2563EB' },
});
