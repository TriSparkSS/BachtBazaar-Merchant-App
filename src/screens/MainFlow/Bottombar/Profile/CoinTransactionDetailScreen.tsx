import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { useAppContext } from '../../../../context/AppContext';
import {
  formatCoinDate,
  formatCoins,
  getCoinSourceIcon,
  getCoinSourceLabel,
  getCoinTypeColor,
  getCoinTypeLabel,
  getSignedCoinAmount,
} from '../../../../helpers/coinUtils';
import { appAlert } from '../../../../services/dialogService';
import { CoinTransaction, fetchCoinTransactionByIdRequest } from '../../../../services/coinApi';

type RouteParams = {
  transactionId: string;
};

const InfoRow = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}</Text>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

const CoinTransactionDetailScreen = () => {
  const route = useRoute<any>();
  const { authToken } = useAppContext();
  const transactionId = (route.params as RouteParams)?.transactionId;
  const [transaction, setTransaction] = useState<CoinTransaction | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadTransaction = useCallback(async () => {
    if (!authToken || !transactionId) {
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      const response = await fetchCoinTransactionByIdRequest(authToken, transactionId);
      setTransaction(response.data || null);
    } catch (error: any) {
      appAlert('Transaction', error?.message || 'Unable to load transaction details.');
      setTransaction(null);
    } finally {
      setIsLoading(false);
    }
  }, [authToken, transactionId]);

  useFocusEffect(
    useCallback(() => {
      loadTransaction();
    }, [loadTransaction]),
  );

  const typeStyle = getCoinTypeColor(transaction?.type);

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Transaction Details" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color="#CA8A04" />
        </View>
      ) : !transaction ? (
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Transaction not found.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.heroCard, { borderColor: `${typeStyle.text}33` }]}>
            <View style={[styles.heroIcon, { backgroundColor: typeStyle.bg }]}>
              <MaterialCommunityIcons
                name={getCoinSourceIcon(transaction.source) as any}
                size={32}
                color={typeStyle.text}
              />
            </View>
            <Text style={[styles.heroAmount, { color: typeStyle.text }]}>
              {getSignedCoinAmount(transaction.type, transaction.amount)}
            </Text>
            <Text style={styles.heroUnit}>Bachat Coins</Text>
            <View style={[styles.typeBadge, { backgroundColor: typeStyle.bg }]}>
              <Text style={[styles.typeBadgeText, { color: typeStyle.text }]}>
                {getCoinTypeLabel(transaction.type)}
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Transaction Info</Text>
            <InfoRow label="Source" value={getCoinSourceLabel(transaction.source)} />
            <InfoRow label="Type" value={getCoinTypeLabel(transaction.type)} />
            <InfoRow label="Amount" value={`${formatCoins(transaction.amount)} coins`} />
            <InfoRow label="Date" value={formatCoinDate(transaction.createdAt)} />
            {transaction.description ? (
              <InfoRow label="Description" value={transaction.description} />
            ) : null}
            <InfoRow label="Transaction ID" value={transaction._id} />
          </View>
        </ScrollView>
      )}
    </ScreenSafeArea>
  );
};

export default CoinTransactionDetailScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 14, color: '#64748B' },
  content: { padding: 14, paddingBottom: 24, gap: 12 },
  heroCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  heroAmount: { fontSize: 36, fontWeight: '800' },
  heroUnit: { fontSize: 14, fontWeight: '600', color: '#64748B' },
  typeBadge: { marginTop: 8, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  typeBadgeText: { fontSize: 12, fontWeight: '800' },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  infoRow: { gap: 4 },
  infoLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', textTransform: 'uppercase' },
  infoValue: { fontSize: 14, fontWeight: '700', color: '#0F172A', lineHeight: 20 },
});
