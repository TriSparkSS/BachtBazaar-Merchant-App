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
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import {
  formatCoinDateShort,
  formatCoins,
  getCoinSourceIcon,
  getCoinSourceLabel,
  getCoinTypeColor,
  getCoinTypeLabel,
  getExpiryLabel,
  getSignedCoinAmount,
  isExpiringSoon,
} from '../../../../helpers/coinUtils';
import { appAlert } from '../../../../services/dialogService';
import {
  CoinHistorySummary,
  CoinTransaction,
  CoinWallet,
  fetchCoinHistoryRequest,
  fetchCoinHistorySummaryRequest,
  fetchCoinWalletRequest,
} from '../../../../services/coinApi';

const CoinWalletScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken } = useAppContext();
  const [wallet, setWallet] = useState<CoinWallet | null>(null);
  const [summary, setSummary] = useState<CoinHistorySummary | null>(null);
  const [recentHistory, setRecentHistory] = useState<CoinTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadWalletData = useCallback(
    async (isPullToRefresh = false) => {
      if (!authToken) {
        setWallet(null);
        setSummary(null);
        setRecentHistory([]);
        setIsLoading(false);
        return;
      }

      try {
        if (isPullToRefresh) setRefreshing(true);
        else setIsLoading(true);

        const [walletRes, summaryRes, historyRes] = await Promise.all([
          fetchCoinWalletRequest(authToken),
          fetchCoinHistorySummaryRequest(authToken),
          fetchCoinHistoryRequest(authToken, 1, 5),
        ]);

        setWallet(walletRes.data || null);
        setSummary(summaryRes.data || null);
        setRecentHistory(historyRes.data || []);
      } catch (error: any) {
        appAlert('Wallet', error?.message || 'Unable to load wallet data.');
        setWallet(null);
        setSummary(null);
        setRecentHistory([]);
      } finally {
        setIsLoading(false);
        setRefreshing(false);
      }
    },
    [authToken],
  );

  useFocusEffect(
    useCallback(() => {
      loadWalletData();
    }, [loadWalletData]),
  );

  const balance = summary?.currentBalance ?? wallet?.totalBalance ?? 0;

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Bachat Coins" subtitle="Balance, batches and activity" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={recentHistory}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => loadWalletData(true)} colors={[colors.primary]} />
          }
          ListHeaderComponent={
            <>
              <View style={styles.balanceCard}>
                <View style={styles.balanceRow}>
                  <View style={styles.coinIconWrap}>
                    <MaterialCommunityIcons name="circle-multiple" size={22} color="#CA8A04" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.balanceLabel}>Available Balance</Text>
                    <View style={styles.balanceValueRow}>
                      <Text style={styles.balanceValue}>{formatCoins(balance)}</Text>
                      <Text style={styles.balanceUnit}>coins</Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={styles.historyBtn}
                    activeOpacity={0.85}
                    onPress={() => navigation.navigate('CoinHistoryScreen')}
                  >
                    <MaterialCommunityIcons name="history" size={16} color={colors.primary} />
                    <Text style={styles.historyBtnText}>History</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statCard}>
                  <MaterialCommunityIcons name="trending-up" size={15} color="#16A34A" />
                  <Text style={styles.statValue}>{formatCoins(summary?.lifetimeEarned ?? wallet?.lifetimeEarned)}</Text>
                  <Text style={styles.statLabel}>Earned</Text>
                </View>
                <View style={styles.statCard}>
                  <MaterialCommunityIcons name="cart-outline" size={15} color="#DC2626" />
                  <Text style={styles.statValue}>{formatCoins(summary?.lifetimeSpent ?? wallet?.lifetimeSpent)}</Text>
                  <Text style={styles.statLabel}>Spent</Text>
                </View>
                <View style={styles.statCard}>
                  <MaterialCommunityIcons name="clock-alert-outline" size={15} color="#64748B" />
                  <Text style={styles.statValue}>{formatCoins(summary?.totalExpired ?? 0)}</Text>
                  <Text style={styles.statLabel}>Expired</Text>
                </View>
              </View>

              {wallet?.activeBatches?.length ? (
                <View style={styles.sectionCard}>
                  <Text style={styles.sectionTitle}>Active Batches</Text>
                  {wallet.activeBatches.map((batch) => {
                    const expiringSoon = isExpiringSoon(batch.expiresAt);
                    return (
                      <View key={batch._id} style={styles.batchRow}>
                        <View style={[styles.batchIcon, { backgroundColor: expiringSoon ? '#FEF3C7' : '#FFFBEB' }]}>
                          <MaterialCommunityIcons
                            name={getCoinSourceIcon(batch.source) as any}
                            size={16}
                            color={expiringSoon ? '#D97706' : '#CA8A04'}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.batchTitle}>{getCoinSourceLabel(batch.source)}</Text>
                          <Text style={styles.batchMeta}>
                            {formatCoins(batch.remainingAmount)} / {formatCoins(batch.amount)}
                          </Text>
                          {batch.expiresAt ? (
                            <Text style={[styles.batchExpiry, expiringSoon && styles.batchExpiryWarn]}>
                              {getExpiryLabel(batch.expiresAt)}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>Recent Activity</Text>
                <TouchableOpacity activeOpacity={0.85} onPress={() => navigation.navigate('CoinHistoryScreen')}>
                  <Text style={styles.viewAllText}>View All</Text>
                </TouchableOpacity>
              </View>
            </>
          }
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="history" size={28} color="#94A3B8" />
              <Text style={styles.emptyText}>No transactions yet</Text>
            </View>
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
                    size={16}
                    color={typeStyle.text}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyTitle} numberOfLines={1}>
                    {getCoinSourceLabel(item.source)}
                  </Text>
                  <Text style={styles.historySub}>{formatCoinDateShort(item.createdAt)}</Text>
                </View>
                <View style={styles.historyRight}>
                  <Text style={[styles.historyAmount, { color: typeStyle.text }]}>
                    {getSignedCoinAmount(item.type, item.amount)}
                  </Text>
                  <Text style={styles.historyType}>{getCoinTypeLabel(item.type)}</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={18} color="#CBD5E1" />
              </TouchableOpacity>
            );
          }}
        />
      )}
    </ScreenSafeArea>
  );
};

export default CoinWalletScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 12, paddingBottom: 20, gap: 8 },
  balanceCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    marginBottom: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  balanceRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  coinIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
  balanceValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 2 },
  balanceValue: { fontSize: 24, fontWeight: '800', color: '#0F172A' },
  balanceUnit: { fontSize: 12, fontWeight: '700', color: '#CA8A04' },
  historyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  historyBtnText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  statCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    gap: 3,
  },
  statValue: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginTop: 2 },
  statLabel: { fontSize: 10, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
  sectionCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 10,
    marginBottom: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  viewAllText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  batchRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  batchIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  batchTitle: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  batchMeta: { fontSize: 11, color: '#64748B', marginTop: 1 },
  batchExpiry: { fontSize: 10, color: '#64748B', marginTop: 3, fontWeight: '600' },
  batchExpiryWarn: { color: '#D97706' },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 10,
    marginBottom: 6,
  },
  historyIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyTitle: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  historySub: { fontSize: 10, color: '#94A3B8', marginTop: 1 },
  historyRight: { alignItems: 'flex-end', marginRight: 2 },
  historyAmount: { fontSize: 13, fontWeight: '800' },
  historyType: { fontSize: 9, color: '#94A3B8', marginTop: 1, fontWeight: '600' },
  emptyWrap: { alignItems: 'center', gap: 6, paddingVertical: 20 },
  emptyText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
});
