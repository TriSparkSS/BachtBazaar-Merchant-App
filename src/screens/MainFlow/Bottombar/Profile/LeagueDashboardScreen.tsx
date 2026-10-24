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
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import MerchantBlueTick from '../../../../components/MerchantBlueTick';
import { colors } from '../../../../helpers/styles';
import { useAppContext } from '../../../../context/AppContext';
import {
  fetchMerchantLeagueDashboardRequest,
  MerchantLeagueDashboard,
} from '../../../../services/leagueApi';
import {
  calcDaysUntil,
  calcTaskProgressPercent,
  countRemainingTasks,
  resolveLeagueBadgeUri,
} from '../../../../helpers/leagueUtils';
import { appAlert } from '../../../../services/dialogService';

const LeagueDashboardScreen = () => {
  const navigation = useNavigation<any>();
  const { authToken, merchant, merchantProfileSnapshot } = useAppContext();
  const [dashboard, setDashboard] = useState<MerchantLeagueDashboard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const merchantName = String(
    merchant?.name || merchantProfileSnapshot?.name || merchantProfileSnapshot?.merchant?.name || 'Merchant',
  );

  const loadDashboard = useCallback(
    async (refresh = false) => {
      if (!authToken) {
        setDashboard(null);
        setIsLoading(false);
        return;
      }

      try {
        if (refresh) setIsRefreshing(true);
        else setIsLoading(true);
        const response = await fetchMerchantLeagueDashboardRequest(authToken);
        setDashboard(response.data || null);
      } catch (error: any) {
        if (!refresh) {
          appAlert('League dashboard', error?.message || 'Unable to load league data right now.');
        }
        setDashboard(null);
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [authToken],
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const progressPercent = useMemo(() => calcTaskProgressPercent(dashboard?.tasks || []), [dashboard?.tasks]);
  const tasksLeft = useMemo(() => countRemainingTasks(dashboard?.tasks || []), [dashboard?.tasks]);
  const daysLeft = useMemo(
    () => calcDaysUntil(dashboard?.currentLeague?.endDate),
    [dashboard?.currentLeague?.endDate],
  );
  const currentLeague = dashboard?.currentLeague;
  const nextLeague = dashboard?.nextLeague;
  const badgeUri = resolveLeagueBadgeUri(currentLeague?.badgeIcon);
  const themeColor = currentLeague?.themeColor || colors.primary;

  if (isLoading) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="Merchant League" />
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </ScreenSafeArea>
    );
  }

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title="Merchant League" subtitle="Complete tasks and level up" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={() => loadDashboard(true)} colors={[colors.primary]} />}
      >
        <View style={styles.greetingCard}>
          <View style={styles.nameRow}>
            <Text style={styles.greetingTitle}>Hello, {merchantName.split(' ')[0]} 👋</Text>
            <MerchantBlueTick size={16} />
          </View>
          <Text style={styles.greetingSub}>Let&apos;s grow your business today!</Text>
        </View>

        <View style={[styles.currentLeagueCard, { borderColor: `${themeColor}33` }]}>
          <View style={styles.currentLeagueTop}>
            {badgeUri ? (
              <Image source={{ uri: badgeUri }} style={styles.leagueBadgeImage} resizeMode="contain" />
            ) : (
              <View style={[styles.leagueBadgeFallback, { backgroundColor: `${themeColor}22` }]}>
                <MaterialCommunityIcons name="shield-star" size={32} color={themeColor} />
              </View>
            )}
            <View style={styles.currentLeagueBody}>
              <Text style={styles.currentLeagueLabel}>You are a</Text>
              <Text style={[styles.currentLeagueName, { color: themeColor }]}>
                {currentLeague?.name || 'League Member'}
              </Text>
              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${progressPercent}%`, backgroundColor: themeColor }]} />
              </View>
              <Text style={styles.progressText}>{progressPercent}% Progress</Text>
            </View>
          </View>

          <View style={styles.innerInfoRow}>
            <View style={styles.innerInfoCard}>
              <MaterialCommunityIcons name="calendar-clock" size={18} color="#B45309" />
              <Text style={styles.innerInfoValue}>{daysLeft != null ? `${daysLeft} Days Left` : 'Open cycle'}</Text>
              <Text style={styles.innerInfoLabel}>to level up</Text>
            </View>
            {nextLeague ? (
              <TouchableOpacity
                style={styles.innerInfoCard}
                activeOpacity={0.85}
                onPress={() =>
                  navigation.navigate('LeagueLevelDetailScreen', {
                    league: nextLeague,
                    dashboard,
                  })
                }
              >
                <View style={styles.nextLevelHeader}>
                  {resolveLeagueBadgeUri(nextLeague.badgeIcon) ? (
                    <Image source={{ uri: resolveLeagueBadgeUri(nextLeague.badgeIcon)! }} style={styles.nextBadge} resizeMode="contain" />
                  ) : (
                    <MaterialCommunityIcons name="shield-star-outline" size={20} color="#CA8A04" />
                  )}
                  <MaterialCommunityIcons name="chevron-right" size={18} color="#64748B" />
                </View>
                <Text style={styles.innerInfoLabel}>Next Level</Text>
                <Text style={styles.nextLevelName}>{nextLeague.name}</Text>
                <Text style={styles.nextLevelHint}>
                  Earn {dashboard?.pointsToNextLeague || nextLeague.minPointsRequired || 0} coins
                </Text>
              </TouchableOpacity>
            ) : (
              <View style={styles.innerInfoCard}>
                <MaterialCommunityIcons name="trophy-outline" size={22} color="#CA8A04" />
                <Text style={styles.innerInfoValue}>Top tier</Text>
                <Text style={styles.innerInfoLabel}>Keep completing tasks</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.statsRow}>
          <StatCard icon="database" iconColor="#CA8A04" label="Coins Earned" value={String(dashboard?.totalPoints ?? 0)} />
          <StatCard icon="clipboard-check-outline" iconColor="#16A34A" label="Tasks Left" value={String(tasksLeft)} />
          <StatCard icon="chart-bar" iconColor="#2563EB" label="Overall Progress" value={`${progressPercent}%`} />
          <StatCard
            icon="storefront-outline"
            iconColor="#7C3AED"
            label="Claims Handled"
            value={String(dashboard?.merchantStats?.CLAIMS_HANDLED ?? 0)}
          />
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Task Checklist</Text>
            <View style={styles.sectionProgressWrap}>
              <View style={styles.sectionProgressTrack}>
                <View style={[styles.sectionProgressFill, { width: `${progressPercent}%` }]} />
              </View>
              <Text style={styles.sectionProgressText}>{progressPercent}% Completed</Text>
            </View>
          </View>

          {(dashboard?.tasks || []).length === 0 ? (
            <View style={styles.emptyTasks}>
              <MaterialCommunityIcons name="clipboard-text-outline" size={28} color="#94A3B8" />
              <Text style={styles.emptyTasksText}>No tasks assigned for this league yet.</Text>
            </View>
          ) : (
            dashboard?.tasks.map((task, index) => {
              const target = Math.max(task.targetValue || 1, 1);
              const progressLabel = `${task.currentCount}/${target}`;
              return (
                <View
                  key={task.taskId || `task-${index}`}
                  style={[styles.taskRow, index < (dashboard?.tasks.length || 0) - 1 && styles.taskRowDivider]}
                >
                  <View style={[styles.taskIconWrap, task.isCompleted && styles.taskIconWrapDone]}>
                    <MaterialCommunityIcons
                      name={task.isCompleted ? 'check-circle' : 'checkbox-blank-circle-outline'}
                      size={20}
                      color={task.isCompleted ? '#16A34A' : colors.primaryDark}
                    />
                  </View>
                  <View style={styles.taskBody}>
                    <Text style={styles.taskTitle}>{task.title}</Text>
                    {task.description ? <Text style={styles.taskDescription}>{task.description}</Text> : null}
                    <Text style={styles.taskReward}>+{task.pointsReward} coins</Text>
                  </View>
                  <View style={styles.taskRight}>
                    <Text style={styles.taskProgress}>{progressLabel}</Text>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#94A3B8" />
                  </View>
                </View>
              );
            })
          )}

          <View style={styles.motivationBanner}>
            <MaterialCommunityIcons name="rocket-launch-outline" size={18} color="#B45309" />
            <Text style={styles.motivationText}>Complete all tasks to level up and unlock more benefits!</Text>
          </View>
        </View>

        <View style={styles.quickActionsRow}>
          <QuickAction
            icon="map-outline"
            label="View All Levels"
            onPress={() => navigation.navigate('LeagueLevelsScreen', { dashboard })}
          />
          <QuickAction
            icon="history"
            label="History"
            onPress={() => navigation.navigate('LeagueLeaderboardScreen')}
          />
          <QuickAction
            icon="medal-outline"
            label="Leaderboard"
            onPress={() => navigation.navigate('LeagueLeaderboardScreen')}
          />
        </View>

        {currentLeague ? (
          <TouchableOpacity
            style={styles.detailLink}
            activeOpacity={0.85}
            onPress={() =>
              navigation.navigate('LeagueLevelDetailScreen', {
                league: currentLeague,
                dashboard,
              })
            }
          >
            <Text style={styles.detailLinkText}>View current level details</Text>
            <MaterialCommunityIcons name="chevron-right" size={18} color={colors.primaryDark} />
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </ScreenSafeArea>
  );
};

const StatCard = ({
  icon,
  iconColor,
  label,
  value,
}: {
  icon: string;
  iconColor: string;
  label: string;
  value: string;
}) => (
  <View style={styles.statCard}>
    <MaterialCommunityIcons name={icon as any} size={18} color={iconColor} />
    <Text style={styles.statValue}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const QuickAction = ({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) => (
  <TouchableOpacity style={styles.quickAction} activeOpacity={0.85} onPress={onPress}>
    <MaterialCommunityIcons name={icon as any} size={20} color={colors.primaryDark} />
    <Text style={styles.quickActionText}>{label}</Text>
  </TouchableOpacity>
);

export default LeagueDashboardScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 12, paddingBottom: 24, gap: 10 },
  greetingCard: { gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  greetingTitle: { flexShrink: 1, fontSize: 18, fontWeight: '800', color: '#0F172A' },
  greetingSub: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  currentLeagueCard: {
    borderRadius: 14,
    backgroundColor: '#fff',
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  currentLeagueTop: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  leagueBadgeImage: { width: 52, height: 52, borderRadius: 12, backgroundColor: '#F8FAFC' },
  leagueBadgeFallback: {
    width: 52,
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  currentLeagueBody: { flex: 1, gap: 5 },
  currentLeagueLabel: { fontSize: 10, color: '#64748B', fontWeight: '700', textTransform: 'uppercase' },
  currentLeagueName: { fontSize: 16, fontWeight: '800' },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 999 },
  progressText: { fontSize: 11, color: '#64748B', fontWeight: '700' },
  innerInfoRow: { flexDirection: 'row', gap: 8 },
  innerInfoCard: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    gap: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  innerInfoValue: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  innerInfoLabel: { fontSize: 10, color: '#64748B', fontWeight: '600' },
  nextLevelHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  nextBadge: { width: 28, height: 28, borderRadius: 8 },
  nextLevelName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  nextLevelHint: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statCard: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 10,
    gap: 3,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statValue: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  statLabel: { fontSize: 10, color: '#64748B', fontWeight: '600' },
  sectionCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 8,
  },
  sectionHeader: { gap: 6 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  sectionProgressWrap: { gap: 4 },
  sectionProgressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  sectionProgressFill: { height: '100%', borderRadius: 999, backgroundColor: '#F59E0B' },
  sectionProgressText: { fontSize: 11, color: '#64748B', fontWeight: '700', alignSelf: 'flex-end' },
  emptyTasks: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  emptyTasksText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  taskRowDivider: { borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  taskIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskIconWrapDone: { backgroundColor: '#DCFCE7' },
  taskBody: { flex: 1, gap: 2 },
  taskTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  taskDescription: { fontSize: 11, color: '#64748B' },
  taskReward: { fontSize: 11, color: '#CA8A04', fontWeight: '700' },
  taskRight: { alignItems: 'flex-end', gap: 2 },
  taskProgress: { fontSize: 12, fontWeight: '800', color: colors.primaryDark },
  motivationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFF7ED',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  motivationText: { flex: 1, fontSize: 12, color: '#9A3412', fontWeight: '700', lineHeight: 17 },
  quickActionsRow: { flexDirection: 'row', gap: 8 },
  quickAction: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickActionText: { fontSize: 11, fontWeight: '700', color: '#334155', textAlign: 'center' },
  detailLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
  },
  detailLinkText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
});
