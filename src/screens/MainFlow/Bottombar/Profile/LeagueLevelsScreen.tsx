import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import {
  fetchLeagueTiersRequest,
  fetchMerchantLeagueDashboardRequest,
  LeagueTier,
  MerchantLeagueDashboard,
} from '../../../../services/leagueApi';
import {
  calcTaskProgressPercent,
  resolveLeagueBadgeUri,
  resolveLeagueCrownStyle,
  resolveLeagueTierTheme,
  resolveTierProgressPercent,
  resolveTierStatus,
} from '../../../../helpers/leagueUtils';

const STATUS_LABELS = {
  completed: { text: 'CLEARED', bg: '#DCFCE7', color: '#15803D', icon: 'check-decagram' },
  current: { text: 'ACTIVE', bg: '#EFF6FF', color: colors.primary, icon: 'lightning-bolt' },
  locked: { text: 'LOCKED', bg: '#F1F5F9', color: '#64748B', icon: 'lock' },
} as const;

const LeagueLevelsScreen = () => {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const initialDashboard = route?.params?.dashboard as MerchantLeagueDashboard | undefined;
  const { authToken } = useAppContext();
  const [dashboard, setDashboard] = useState<MerchantLeagueDashboard | null>(initialDashboard || null);
  const [tiers, setTiers] = useState<LeagueTier[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadData = useCallback(
    async (refresh = false) => {
      if (!authToken) {
        setIsLoading(false);
        return;
      }

      try {
        if (refresh) setIsRefreshing(true);
        else setIsLoading(true);

        const [tiersResponse, dashboardResponse] = await Promise.all([
          fetchLeagueTiersRequest(authToken),
          fetchMerchantLeagueDashboardRequest(authToken),
        ]);

        setTiers(tiersResponse.data || []);
        setDashboard(dashboardResponse.data || null);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [authToken],
  );

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  const currentLeague = dashboard?.currentLeague;
  const currentLeagueName = currentLeague?.name || 'League Member';
  const currentCrown = resolveLeagueCrownStyle(currentLeagueName, currentLeague?.themeColor);
  const totalPoints = dashboard?.totalPoints ?? 0;

  const levelCards = useMemo(
    () => [...tiers].sort((a, b) => Number(b.tierRank) - Number(a.tierRank)),
    [tiers],
  );

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="All League Levels" subtitle="Quest path · Bronze to Diamond" />

      {isLoading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={() => loadData(true)} colors={[colors.primary]} />
          }
        >
          <LinearGradient colors={[colors.primaryDark, colors.primary, colors.primaryLight]} style={styles.heroCard}>
            <View style={styles.heroRow}>
              <View style={styles.heroIcon}>
                <MaterialCommunityIcons name="gamepad-variant" size={16} color="#FDE68A" />
              </View>
              <View style={styles.heroCopy}>
                <Text style={styles.heroTag}>QUEST PATH</Text>
                <Text style={styles.heroTitle}>Climb to Diamond</Text>
              </View>
              {currentLeague ? (
                <View style={[styles.heroLeagueChip, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
                  <MaterialCommunityIcons name={currentCrown.icon as any} size={11} color="#FDE68A" />
                  <Text style={styles.heroLeagueText} numberOfLines={1}>
                    {currentLeagueName}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={styles.statsRow}>
              <View style={styles.statPill}>
                <MaterialCommunityIcons name="circle-multiple" size={12} color="#FDE68A" />
                <Text style={styles.statValue}>{totalPoints}</Text>
                <Text style={styles.statLabel}>Coins</Text>
              </View>
              <View style={styles.statPill}>
                <MaterialCommunityIcons name="stairs" size={12} color="#BFDBFE" />
                <Text style={styles.statValue}>{levelCards.length || 0}</Text>
                <Text style={styles.statLabel}>Levels</Text>
              </View>
              <View style={styles.statPill}>
                <MaterialCommunityIcons name="target" size={12} color="#86EFAC" />
                <Text style={styles.statValue}>{dashboard ? `${calcTaskProgressPercent(dashboard.tasks || [])}%` : '0%'}</Text>
                <Text style={styles.statLabel}>Quest XP</Text>
              </View>
            </View>
          </LinearGradient>

          <View style={styles.pathHeader}>
            <Text style={styles.pathTitle}>Level Map</Text>
            <Text style={styles.pathSub}>Top = Diamond · Bottom = Bronze</Text>
          </View>

          {levelCards.length === 0 ? (
            <View style={styles.emptyWrap}>
              <MaterialCommunityIcons name="shield-off-outline" size={28} color="#94A3B8" />
              <Text style={styles.emptyTitle}>No league levels yet</Text>
            </View>
          ) : (
            <View style={styles.ladderWrap}>
              <View style={styles.ladderLine} />
              {levelCards.map((tier, index) => {
                const status = resolveTierStatus(tier, dashboard?.currentLeague);
                const progress = resolveTierProgressPercent(tier, dashboard);
                const badgeUri = resolveLeagueBadgeUri(tier.badgeIcon);
                const theme = resolveLeagueTierTheme(tier);
                const crown = resolveLeagueCrownStyle(tier.name, tier.themeColor);
                const themeColor = tier.themeColor || theme.color;
                const isLocked = status === 'locked';
                const isCurrent = status === 'current';
                const statusUi = STATUS_LABELS[status];
                const displayRank = index + 1;
                const isElite = displayRank === 1;
                const isLast = index === levelCards.length - 1;

                return (
                  <View key={tier._id} style={styles.ladderStep}>
                    <View style={styles.nodeCol}>
                      <View
                        style={[
                          styles.nodeBadge,
                          isElite && styles.nodeBadgeElite,
                          isCurrent && { borderColor: themeColor, backgroundColor: `${themeColor}16` },
                        ]}
                      >
                        {isElite ? (
                          <MaterialCommunityIcons name="crown" size={11} color="#D97706" />
                        ) : (
                          <Text style={[styles.nodeRank, isCurrent && { color: themeColor }]}>#{displayRank}</Text>
                        )}
                      </View>
                      {!isLast ? <View style={[styles.nodeLine, status === 'completed' && styles.nodeLineDone]} /> : null}
                    </View>

                    <TouchableOpacity
                      style={[styles.cardShell, isCurrent && { borderColor: themeColor }]}
                      activeOpacity={isLocked ? 1 : 0.88}
                      onPress={() => {
                        if (isLocked) return;
                        navigation.navigate('LeagueLevelDetailScreen', { league: tier, dashboard });
                      }}
                    >
                      <View style={[styles.cardInner, isLocked && styles.cardLocked]}>
                        <View style={styles.cardTop}>
                          <View style={[styles.tierTag, { backgroundColor: `${themeColor}18` }]}>
                            <Text style={[styles.tierTagText, { color: themeColor }]}>{theme.gameTag}</Text>
                          </View>
                          <View style={[styles.statusTag, { backgroundColor: statusUi.bg }]}>
                            <MaterialCommunityIcons name={statusUi.icon as any} size={10} color={statusUi.color} />
                            <Text style={[styles.statusTagText, { color: statusUi.color }]}>{statusUi.text}</Text>
                          </View>
                        </View>

                        <View style={styles.cardMain}>
                          <View style={[styles.badgeWrap, { borderColor: `${themeColor}33` }]}>
                            {badgeUri ? (
                              <Image source={{ uri: badgeUri }} style={styles.badgeImg} resizeMode="contain" />
                            ) : (
                              <View style={[styles.badgeFallback, { backgroundColor: `${themeColor}12` }]}>
                                <MaterialCommunityIcons name={crown.icon as any} size={18} color={themeColor} />
                              </View>
                            )}
                          </View>

                          <View style={styles.cardBody}>
                            <Text style={[styles.tierName, isLocked && styles.tierNameMuted]} numberOfLines={1}>
                              {tier.name}
                            </Text>
                            <View style={styles.metaRow}>
                              <Text style={styles.metaText}>LV.{tier.tierRank}</Text>
                              <Text style={styles.metaDot}>·</Text>
                              <MaterialCommunityIcons name="circle-multiple" size={10} color="#94A3B8" />
                              <Text style={styles.metaText}>{tier.minPointsRequired || 0}</Text>
                            </View>
                            <View style={styles.xpTrack}>
                              <View
                                style={[
                                  styles.xpFill,
                                  {
                                    width: `${progress}%`,
                                    backgroundColor:
                                      status === 'completed' ? '#16A34A' : isCurrent ? themeColor : '#CBD5E1',
                                  },
                                ]}
                              />
                            </View>
                            <View style={styles.xpRow}>
                              <Text style={styles.xpLabel}>XP {progress}%</Text>
                              {!isLocked ? (
                                <MaterialCommunityIcons name="chevron-right" size={14} color={themeColor} />
                              ) : (
                                <Text style={styles.unlockText}>Need {tier.minPointsRequired || 0} coins</Text>
                              )}
                            </View>
                          </View>
                        </View>

                        {isCurrent ? (
                          <View style={[styles.liveBar, { backgroundColor: themeColor }]}>
                            <MaterialCommunityIcons name="map-marker-radius" size={10} color="#fff" />
                            <Text style={styles.liveBarText}>YOU ARE HERE</Text>
                          </View>
                        ) : null}
                      </View>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          )}

          <TouchableOpacity
            style={styles.dashboardBtn}
            activeOpacity={0.88}
            onPress={() => navigation.navigate('LeagueDashboardScreen')}
          >
            <MaterialCommunityIcons name="sword-cross" size={16} color={colors.primary} />
            <Text style={styles.dashboardBtnText}>Open Quest Board</Text>
            <MaterialCommunityIcons name="arrow-right" size={16} color={colors.primary} />
          </TouchableOpacity>
        </ScrollView>
      )}
    </ScreenSafeArea>
  );
};

export default LeagueLevelsScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FA' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 12, paddingBottom: 24, gap: 10 },
  heroCard: {
    borderRadius: 14,
    padding: 10,
    gap: 8,
    shadowColor: colors.primaryDark,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 4,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCopy: { flex: 1 },
  heroTag: { fontSize: 9, fontWeight: '900', color: 'rgba(255,255,255,0.72)', letterSpacing: 0.8 },
  heroTitle: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  heroLeagueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    maxWidth: 96,
  },
  heroLeagueText: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },
  statsRow: { flexDirection: 'row', gap: 6 },
  statPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 10,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  statValue: { fontSize: 11, fontWeight: '900', color: '#FFFFFF' },
  statLabel: { fontSize: 9, fontWeight: '700', color: 'rgba(255,255,255,0.75)' },
  pathHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  pathTitle: { fontSize: 13, fontWeight: '800', color: '#1B202D' },
  pathSub: { fontSize: 10, fontWeight: '600', color: '#64748B' },
  emptyWrap: { alignItems: 'center', gap: 6, paddingVertical: 32 },
  emptyTitle: { fontSize: 13, fontWeight: '700', color: '#64748B' },
  ladderWrap: { position: 'relative', paddingLeft: 2 },
  ladderLine: {
    position: 'absolute',
    left: 14,
    top: 16,
    bottom: 16,
    width: 2,
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
  },
  ladderStep: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  nodeCol: { width: 28, alignItems: 'center' },
  nodeBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  nodeBadgeElite: { borderColor: '#FDE68A', backgroundColor: '#FFFBEB' },
  nodeRank: { fontSize: 9, fontWeight: '900', color: '#64748B' },
  nodeLine: { width: 2, flex: 1, minHeight: 12, backgroundColor: '#E2E8F0', marginTop: 3 },
  nodeLineDone: { backgroundColor: '#86EFAC' },
  cardShell: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  cardInner: { padding: 8, gap: 6 },
  cardLocked: { opacity: 0.9 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tierTag: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  tierTagText: { fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },
  statusTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  statusTagText: { fontSize: 8, fontWeight: '900', letterSpacing: 0.3 },
  cardMain: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badgeWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    backgroundColor: '#F8FAFC',
  },
  badgeImg: { width: '100%', height: '100%' },
  badgeFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, gap: 3 },
  tierName: { fontSize: 13, fontWeight: '800', color: '#1B202D' },
  tierNameMuted: { color: '#64748B' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  metaText: { fontSize: 9, fontWeight: '700', color: '#94A3B8' },
  metaDot: { fontSize: 9, color: '#CBD5E1' },
  xpTrack: {
    height: 4,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
    marginTop: 1,
  },
  xpFill: { height: '100%', borderRadius: 999 },
  xpRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  xpLabel: { fontSize: 9, fontWeight: '800', color: '#64748B' },
  unlockText: { fontSize: 8, fontWeight: '700', color: '#94A3B8' },
  liveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderRadius: 8,
    paddingVertical: 4,
    marginTop: 2,
  },
  liveBarText: { fontSize: 8, fontWeight: '900', color: '#FFFFFF', letterSpacing: 0.5 },
  dashboardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 11,
    marginTop: 2,
  },
  dashboardBtnText: { fontSize: 12, fontWeight: '800', color: colors.primary },
});
