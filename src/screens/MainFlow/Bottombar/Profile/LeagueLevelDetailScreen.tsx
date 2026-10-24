import React, { useMemo } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useRoute } from '@react-navigation/native';
import ScreenSafeArea from '../../../../components/ScreenSafeArea';
import ScreenHeader from '../../../../components/ScreenHeader';
import { colors } from '../../../../helpers/styles';
import { LeagueTier, MerchantLeagueDashboard } from '../../../../services/leagueApi';
import {
  calcTaskProgressPercent,
  formatLeagueMetricLabel,
  resolveLeagueBadgeUri,
  resolveTierStatus,
} from '../../../../helpers/leagueUtils';

const LeagueLevelDetailScreen = () => {
  const route = useRoute<any>();
  const league = route?.params?.league as LeagueTier | undefined;
  const dashboard = route?.params?.dashboard as MerchantLeagueDashboard | undefined;

  const isCurrentLevel = useMemo(
    () => resolveTierStatus(league || { _id: '', name: '', tierRank: 0, minPointsRequired: 0 }, dashboard?.currentLeague) === 'current',
    [league, dashboard?.currentLeague],
  );

  const progressPercent = useMemo(() => {
    if (!isCurrentLevel) {
      return resolveTierStatus(league || { _id: '', name: '', tierRank: 0, minPointsRequired: 0 }, dashboard?.currentLeague) === 'completed'
        ? 100
        : 0;
    }
    return calcTaskProgressPercent(dashboard?.tasks || []);
  }, [dashboard?.tasks, dashboard?.currentLeague, isCurrentLevel, league]);

  if (!league) {
    return (
      <ScreenSafeArea style={styles.container}>
        <ScreenHeader title="Level Details" />
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>Level not found.</Text>
        </View>
      </ScreenSafeArea>
    );
  }

  const badgeUri = resolveLeagueBadgeUri(league.badgeIcon);
  const themeColor = league.themeColor || colors.primary;

  return (
    <ScreenSafeArea style={styles.container}>
      <ScreenHeader title={league.name} subtitle="Level details and perks" />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.heroCard, { borderColor: `${themeColor}33`, backgroundColor: `${themeColor}10` }]}>
          {badgeUri ? (
            <Image source={{ uri: badgeUri }} style={styles.heroBadge} resizeMode="contain" />
          ) : (
            <View style={[styles.heroBadgeFallback, { backgroundColor: `${themeColor}20` }]}>
              <MaterialCommunityIcons name="shield-star" size={48} color={themeColor} />
            </View>
          )}
          <Text style={[styles.heroTitle, { color: themeColor }]}>{league.name}</Text>
          <Text style={styles.heroSubtitle}>Tier {league.tierRank}</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progressPercent}%`, backgroundColor: themeColor }]} />
          </View>
          <Text style={styles.progressLabel}>{progressPercent}% Progress</Text>
        </View>

        <View style={styles.infoCard}>
          <InfoRow icon="star-circle-outline" label="Minimum points" value={`${league.minPointsRequired || 0} coins`} />
          <InfoRow icon="calendar-sync" label="Cycle" value={(league.cycleType || 'monthly').toUpperCase()} />
          {isCurrentLevel ? (
            <InfoRow icon="database" label="Your coins" value={`${dashboard?.totalPoints ?? 0}`} />
          ) : null}
          {isCurrentLevel && dashboard?.pointsToNextLeague ? (
            <InfoRow icon="arrow-up-bold-circle-outline" label="Points to next level" value={`${dashboard.pointsToNextLeague}`} />
          ) : null}
        </View>

        {league.description ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>About this level</Text>
            <Text style={styles.sectionBody}>{league.description}</Text>
          </View>
        ) : null}

        {Array.isArray(league.perks) && league.perks.length > 0 ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Perks</Text>
            {league.perks.map((perk, index) => (
              <View key={`${perk}-${index}`} style={styles.perkRow}>
                <MaterialCommunityIcons name="check-decagram" size={16} color={themeColor} />
                <Text style={styles.perkText}>{perk}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {isCurrentLevel && (dashboard?.tasks?.length || 0) > 0 ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Your tasks</Text>
            {dashboard?.tasks.map((task, index) => (
              <View key={task.taskId || `task-${index}`} style={[styles.taskRow, index > 0 && styles.taskDivider]}>
                <View style={styles.taskTop}>
                  <Text style={styles.taskTitle}>{task.title}</Text>
                  <Text style={styles.taskReward}>+{task.pointsReward}</Text>
                </View>
                <Text style={styles.taskMetric}>{formatLeagueMetricLabel(task.metricType)}</Text>
                <Text style={styles.taskProgress}>
                  {task.currentCount}/{task.targetValue} · {task.isCompleted ? 'Completed' : 'In progress'}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {isCurrentLevel && dashboard?.merchantStats ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Your stats</Text>
            {Object.entries(dashboard.merchantStats).map(([key, value]) => (
              <View key={key} style={styles.statRow}>
                <Text style={styles.statLabel}>{formatLeagueMetricLabel(key)}</Text>
                <Text style={styles.statValue}>{value}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </ScreenSafeArea>
  );
};

const InfoRow = ({ icon, label, value }: { icon: string; label: string; value: string }) => (
  <View style={styles.infoRow}>
    <View style={styles.infoLeft}>
      <MaterialCommunityIcons name={icon as any} size={16} color={colors.primaryDark} />
      <Text style={styles.infoLabel}>{label}</Text>
    </View>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

export default LeagueLevelDetailScreen;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 14, color: '#64748B', fontWeight: '600' },
  content: { padding: 14, paddingBottom: 28, gap: 12 },
  heroCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    alignItems: 'center',
    gap: 8,
  },
  heroBadge: { width: 88, height: 88, borderRadius: 18, backgroundColor: '#fff' },
  heroBadgeFallback: {
    width: 88,
    height: 88,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: { fontSize: 24, fontWeight: '800' },
  heroSubtitle: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  progressTrack: {
    alignSelf: 'stretch',
    height: 8,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
    marginTop: 4,
  },
  progressFill: { height: '100%', borderRadius: 999 },
  progressLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
  infoCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
  },
  infoRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  infoLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  infoLabel: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  infoValue: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  sectionCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
  sectionBody: { fontSize: 13, color: '#475569', lineHeight: 20, fontWeight: '500' },
  perkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  perkText: { flex: 1, fontSize: 13, color: '#334155', fontWeight: '600' },
  taskRow: { gap: 4, paddingVertical: 8 },
  taskDivider: { borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  taskTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  taskTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: '#0F172A' },
  taskReward: { fontSize: 12, fontWeight: '800', color: '#CA8A04' },
  taskMetric: { fontSize: 11, color: '#64748B', fontWeight: '600' },
  taskProgress: { fontSize: 12, color: colors.primaryDark, fontWeight: '700' },
  statRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  statLabel: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  statValue: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
});
