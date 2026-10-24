import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import {
  fetchMerchantLeagueLeaderboardRequest,
  LeagueLeaderboardEntry,
} from '../../../../services/leagueApi';
import { resolveLeagueBadgeUri } from '../../../../helpers/leagueUtils';

const LeagueLeaderboardScreen = () => {
  const { authToken, merchant } = useAppContext();
  const [entries, setEntries] = useState<LeagueLeaderboardEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadLeaderboard = useCallback(
    async (refresh = false) => {
      if (!authToken) {
        setEntries([]);
        setIsLoading(false);
        return;
      }

      try {
        if (refresh) setIsRefreshing(true);
        else setIsLoading(true);
        const response = await fetchMerchantLeagueLeaderboardRequest(authToken);
        const sorted = [...(response.data || [])].sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));
        setEntries(sorted);
      } catch {
        setEntries([]);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [authToken],
  );

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  const currentMerchantId = merchant?._id;

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="League Leaderboard" subtitle="See how merchants rank in the league" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item) => item._id}
          contentContainerStyle={entries.length === 0 ? styles.emptyList : styles.listContent}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={() => loadLeaderboard(true)} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="podium" size={36} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No leaderboard entries yet</Text>
            </View>
          }
          renderItem={({ item, index }) => {
            const isSelf = item.merchantId?._id === currentMerchantId;
            const league = item.currentLeagueId;
            const badgeUri = resolveLeagueBadgeUri(league?.badgeIcon);
            const themeColor = league?.themeColor || colors.primary;

            return (
              <View style={[styles.row, isSelf && styles.rowSelf]}>
                <View style={styles.rankWrap}>
                  <Text style={styles.rankText}>{index + 1}</Text>
                </View>
                {badgeUri ? (
                  <Image source={{ uri: badgeUri }} style={styles.badge} resizeMode="contain" />
                ) : (
                  <View style={[styles.badgeFallback, { backgroundColor: `${themeColor}18` }]}>
                    <MaterialCommunityIcons name="shield-star" size={18} color={themeColor} />
                  </View>
                )}
                <View style={styles.rowBody}>
                  <Text style={styles.merchantName} numberOfLines={1}>
                    {item.merchantId?.name || 'Merchant'}
                    {isSelf ? ' (You)' : ''}
                  </Text>
                  <Text style={styles.leagueName}>{league?.name || 'League'}</Text>
                </View>
                <View style={styles.pointsWrap}>
                  <Text style={styles.pointsValue}>{item.totalPoints ?? 0}</Text>
                  <Text style={styles.pointsLabel}>coins</Text>
                </View>
              </View>
            );
          }}
        />
      )}
    </ScreenSafeArea>
  );
};

export default LeagueLeaderboardScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 14, paddingBottom: 24, gap: 8 },
  emptyList: { flexGrow: 1, padding: 14 },
  emptyState: { alignItems: 'center', gap: 8, paddingVertical: 48 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#64748B' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  rowSelf: { borderColor: '#BFDBFE', backgroundColor: '#EFF6FF' },
  rankWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: { fontSize: 12, fontWeight: '800', color: '#475569' },
  badge: { width: 36, height: 36, borderRadius: 10 },
  badgeFallback: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: { flex: 1, gap: 2 },
  merchantName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  leagueName: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  pointsWrap: { alignItems: 'flex-end' },
  pointsValue: { fontSize: 16, fontWeight: '800', color: colors.primaryDark },
  pointsLabel: { fontSize: 10, color: '#64748B', fontWeight: '600' },
});
