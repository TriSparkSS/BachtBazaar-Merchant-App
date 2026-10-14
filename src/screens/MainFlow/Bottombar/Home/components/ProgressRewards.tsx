import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import {
  applyProgressOrder,
  loadProgressOrder,
  saveProgressOrder,
  toQuestOrderKey,
} from '../../../../../helpers/goalOrderStorage';
import {
  getQuestTipMessage,
  mapQuestToRewardItem,
  QuestRewardViewModel,
} from '../../../../../helpers/questUtils';
import { QuestDashboardItem } from '../../../../../services/questApi';

const DEFAULT_VISIBLE_COUNT = 3;

type ProgressListItem = QuestRewardViewModel & {
  orderKey: string;
};

type ProgressRewardsProps = {
  quests: QuestDashboardItem[];
  isLoading?: boolean;
  tourAnchorRef?: React.RefObject<View | null>;
};

type ProgressRowProps = ProgressListItem & {
  isLast?: boolean;
  isEditing?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
};

const ProgressRow = ({
  icon,
  title,
  progress,
  count,
  daysLeft,
  color,
  iconBg,
  percent,
  completed,
  isLast,
  isEditing,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
}: ProgressRowProps) => (
  <View style={[styles.rewardRow, !isLast && styles.rewardRowBorder]}>
    <View style={[styles.iconWrap, { backgroundColor: iconBg }]}>
      <MaterialCommunityIcons name={icon as any} size={20} color={color} />
    </View>

    <View style={styles.rewardBody}>
      <View style={styles.rewardTop}>
        <Text style={styles.rewardTitle} numberOfLines={1}>
          {title}
        </Text>
        {isEditing ? (
          <View style={styles.editActions}>
            <TouchableOpacity
              style={[styles.iconBtn, !canMoveUp && styles.iconBtnDisabled]}
              disabled={!canMoveUp}
              onPress={onMoveUp}
            >
              <MaterialCommunityIcons name="chevron-up" size={18} color="#475569" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.iconBtn, !canMoveDown && styles.iconBtnDisabled]}
              disabled={!canMoveDown}
              onPress={onMoveDown}
            >
              <MaterialCommunityIcons name="chevron-down" size={18} color="#475569" />
            </TouchableOpacity>
          </View>
        ) : completed ? (
          <View style={styles.unlockedBadge}>
            <MaterialCommunityIcons name="check-circle" size={12} color="#16A34A" />
            <Text style={styles.unlockedText}>Completed</Text>
          </View>
        ) : (
          <Text style={[styles.rewardPercent, { color }]}>{progress}</Text>
        )}
      </View>

      {!completed ? (
        <Text style={styles.rewardStats}>
          {count}
          {daysLeft ? ` · ${daysLeft}` : ''}
        </Text>
      ) : (
        <Text style={styles.rewardStats}>Goal completed successfully</Text>
      )}

      <View style={styles.progressBg}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${Math.min(percent, 100)}%`,
              backgroundColor: color,
            },
          ]}
        />
      </View>
    </View>
  </View>
);

const buildQuestItems = (quests: QuestDashboardItem[]): ProgressListItem[] =>
  quests.map((quest) => {
    const view = mapQuestToRewardItem(quest);
    return {
      ...view,
      orderKey: toQuestOrderKey(quest.questId),
    };
  });

const ProgressRewards = ({
  quests,
  isLoading = false,
  tourAnchorRef,
}: ProgressRewardsProps) => {
  const [expanded, setExpanded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [orderedItems, setOrderedItems] = useState<ProgressListItem[]>([]);

  useEffect(() => {
    let mounted = true;

    const syncOrder = async () => {
      const questItems = buildQuestItems(quests);
      const savedOrder = (await loadProgressOrder()).filter((key) => key.startsWith('quest:'));
      if (mounted) {
        setOrderedItems(applyProgressOrder(questItems, savedOrder));
      }
    };

    syncOrder();
    return () => {
      mounted = false;
    };
  }, [quests]);

  const visibleItems = useMemo(
    () => (expanded || isEditing ? orderedItems : orderedItems.slice(0, DEFAULT_VISIBLE_COUNT)),
    [expanded, isEditing, orderedItems],
  );

  const completedCount = useMemo(
    () =>
      orderedItems.filter((item) => item.completed).length,
    [orderedItems],
  );

  const canReorder = orderedItems.length > 1;
  const canToggle = !isEditing && orderedItems.length > DEFAULT_VISIBLE_COUNT;
  const tipMessage = useMemo(() => getQuestTipMessage(quests), [quests]);

  const persistOrder = useCallback(async (nextItems: ProgressListItem[]) => {
    setOrderedItems(nextItems);
    await saveProgressOrder(nextItems.map((item) => item.orderKey));
  }, []);

  const moveItem = useCallback(
    (index: number, direction: -1 | 1) => {
      const item = visibleItems[index];
      if (!item) return;

      const globalIndex = orderedItems.findIndex((entry) => entry.orderKey === item.orderKey);
      const nextIndex = globalIndex + direction;
      if (globalIndex < 0 || nextIndex < 0 || nextIndex >= orderedItems.length) return;

      const next = [...orderedItems];
      const [moved] = next.splice(globalIndex, 1);
      next.splice(nextIndex, 0, moved);
      persistOrder(next);
    },
    [orderedItems, persistOrder, visibleItems],
  );

  return (
    <View style={styles.container}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleWrap} ref={tourAnchorRef} collapsable={false}>
          <MaterialCommunityIcons name="trophy-outline" size={16} color="#2563EB" />
          <View>
            <Text style={styles.sectionTitle}>Reward Progress</Text>
            <Text style={styles.sectionSub}>
              Admin quests · {completedCount}/{orderedItems.length || 0} completed
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          {canReorder ? (
            <TouchableOpacity
              style={[styles.headerBtn, isEditing && styles.headerBtnActive]}
              activeOpacity={0.85}
              onPress={() => {
                setIsEditing((prev) => !prev);
                if (isEditing) setExpanded(false);
              }}
            >
              <MaterialCommunityIcons
                name={isEditing ? 'check' : 'swap-vertical'}
                size={16}
                color={isEditing ? '#fff' : '#2563EB'}
              />
              <Text style={[styles.headerBtnText, isEditing && styles.headerBtnTextActive]}>
                {isEditing ? 'Done' : 'Reorder'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={styles.card}>
        {isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color="#2563EB" />
            <Text style={styles.loadingText}>Loading progress...</Text>
          </View>
        ) : orderedItems.length ? (
          visibleItems.map((item, index) => {
            const globalIndex = orderedItems.findIndex((entry) => entry.orderKey === item.orderKey);
            return (
              <ProgressRow
                key={item.orderKey}
                {...item}
                isLast={index === visibleItems.length - 1}
                isEditing={isEditing}
                canMoveUp={globalIndex > 0}
                canMoveDown={globalIndex < orderedItems.length - 1}
                onMoveUp={() => moveItem(index, -1)}
                onMoveDown={() => moveItem(index, 1)}
              />
            );
          })
        ) : (
          <View style={styles.emptyWrap}>
            <MaterialCommunityIcons name="gift-outline" size={28} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No admin quests yet</Text>
            <Text style={styles.emptySub}>
              Platform reward quests from Bachat Bazaar will show up here when available.
            </Text>
          </View>
        )}

        {canToggle ? (
          <TouchableOpacity
            style={styles.toggleBtn}
            activeOpacity={0.75}
            onPress={() => setExpanded((prev) => !prev)}
          >
            <Text style={styles.toggleBtnText}>
              {expanded ? 'Show Less' : 'Show All Progress'}
            </Text>
            <MaterialCommunityIcons
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={18}
              color="#2563EB"
            />
          </TouchableOpacity>
        ) : null}

        {!isLoading ? (
          <View style={styles.tipBox}>
            <MaterialCommunityIcons name="lightbulb-on-outline" size={16} color="#D97706" />
            <Text style={styles.tipText}>{tipMessage}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
};

export default ProgressRewards;

const styles = StyleSheet.create({
  container: { marginBottom: 8 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 2,
    gap: 8,
  },
  sectionTitleWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#1E293B' },
  sectionSub: { fontSize: 12, fontWeight: '600', color: '#64748B', marginTop: 2 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
  },
  headerBtnActive: { backgroundColor: '#2563EB' },
  headerBtnText: { fontSize: 12, fontWeight: '700', color: '#2563EB' },
  headerBtnTextActive: { color: '#fff' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#16A34A',
  },
  addBtnText: { fontSize: 12, fontWeight: '800', color: '#fff' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 14,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
      },
      android: { elevation: 3 },
    }),
  },
  loadingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 28,
  },
  loadingText: { fontSize: 12, color: '#64748B', fontWeight: '600' },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 28,
    paddingHorizontal: 12,
  },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: '#1E293B' },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center', lineHeight: 18 },
  emptyBtn: {
    marginTop: 8,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  emptyBtnText: { fontSize: 13, fontWeight: '700', color: '#2563EB' },
  rewardRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 14,
  },
  rewardRowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#EEF2F7',
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  rewardBody: { flex: 1 },
  rewardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 3,
  },
  rewardTitle: { flex: 1, fontSize: 13, fontWeight: '700', color: '#1E293B' },
  rewardPercent: { fontSize: 13, fontWeight: '800' },
  rewardStats: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
    marginBottom: 8,
  },
  progressBg: {
    height: 5,
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 999 },
  unlockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF3',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  unlockedText: { fontSize: 11, fontWeight: '700', color: '#16A34A' },
  editActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iconBtnDisabled: { opacity: 0.35 },
  deleteBtn: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 2,
    marginBottom: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
  },
  toggleBtnText: { fontSize: 13, fontWeight: '700', color: '#2563EB' },
  tipBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FEF3C7',
  },
  tipText: {
    flex: 1,
    fontSize: 12,
    color: '#92400E',
    fontWeight: '500',
    lineHeight: 17,
  },
});
