import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Feather from 'react-native-vector-icons/Feather';
import { colors } from '../../../../../helpers/styles';
import { getMilestoneActionLabel, getMilestoneProgressPercent } from '../../../../../helpers/milestoneUtils';
import { appAlert } from '../../../../../services/dialogService';
import { cancelUserMilestoneRequest, UserMilestone } from '../../../../../services/milestoneApi';
// Personal goals stay in the project, but this home card no longer uses them.
// import { getGoalProgressPercent, getGoalVisuals } from '../../../../../helpers/goalUtils';
// import { deleteMerchantGoalRequest, MerchantGoal } from '../../../../../services/goalApi';

type Props = {
  goals: UserMilestone[];
  isLoading?: boolean;
  authToken?: string | null;
  onRefresh?: () => void;
  onCreateGoalPress?: () => void;
  onOpenGoal?: (goal: UserMilestone) => void;
  /** Renders below Active Offers with tighter top spacing */
  embedded?: boolean;
};

const HOME_PREVIEW_COUNT = 3;

const isUserGoalDone = (goal: UserMilestone) => {
  const status = String(goal.status || '').toUpperCase();
  return status === 'COMPLETED' || status === 'CLAIMED';
};

const GoalRow = ({
  goal,
  onDelete,
  onOpen,
  isDeleting,
}: {
  goal: UserMilestone;
  onDelete: () => void;
  onOpen?: () => void;
  isDeleting: boolean;
}) => {
  const completed = isUserGoalDone(goal);
  const percent = getMilestoneProgressPercent(goal);
  const progressLabel = `${goal.currentCount ?? 0}/${goal.targetCount}`;

  return (
    <TouchableOpacity style={styles.goalBlock} activeOpacity={0.9} onPress={onOpen}>
      <View style={styles.taskTopRow}>
        <View style={styles.taskLeft}>
          <MaterialCommunityIcons
            name="account-star-outline"
            size={17}
            color={completed ? colors.lightGray : colors.primary}
          />
          <Text style={[styles.taskLabel, completed && styles.taskLabelCompleted]} numberOfLines={2}>
            {goal.title}
          </Text>
        </View>
        <View style={styles.taskRight}>
          {completed ? (
            <MaterialCommunityIcons name="check-circle" size={20} color="#10B981" />
          ) : (
            <Text style={styles.taskAction}>{progressLabel}</Text>
          )}
          {!completed ? (
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={onDelete}
            disabled={isDeleting}
            hitSlop={8}
            accessibilityLabel="Cancel user goal"
          >
            {isDeleting ? (
              <ActivityIndicator size="small" color="#94A3B8" />
            ) : (
              <MaterialCommunityIcons name="trash-can-outline" size={17} color="#94A3B8" />
            )}
          </TouchableOpacity>
          ) : null}
        </View>
      </View>
      <View style={styles.goalProgressTrack}>
        <View
          style={[
            styles.goalProgressFill,
            {
              width: `${Math.min(percent, 100)}%`,
              backgroundColor: completed ? '#10B981' : colors.primary,
            },
          ]}
        />
      </View>
      <Text style={styles.goalProgressMeta}>
        {percent}% · {progressLabel}
        {goal.user?.name ? ` · ${goal.user.name}` : ''}
        {` · ${getMilestoneActionLabel(goal.actionType)}`}
      </Text>
    </TouchableOpacity>
  );
};

const MyPersonalGoalsSection = ({
  goals,
  isLoading = false,
  authToken,
  onRefresh,
  onCreateGoalPress,
  onOpenGoal,
  embedded = false,
}: Props) => {
  const [showAll, setShowAll] = useState(false);
  const [deletingGoalId, setDeletingGoalId] = useState<string | null>(null);

  const sortedGoals = useMemo(() => {
    const active = goals.filter((goal) => !isUserGoalDone(goal));
    const done = goals.filter((goal) => isUserGoalDone(goal));
    return [...active, ...done];
  }, [goals]);

  const visibleGoals = useMemo(
    () => (showAll ? sortedGoals : sortedGoals.slice(0, HOME_PREVIEW_COUNT)),
    [showAll, sortedGoals],
  );

  const completedCount = useMemo(() => goals.filter((goal) => isUserGoalDone(goal)).length, [goals]);
  const overallPercent = useMemo(() => {
    if (!goals.length) return 0;
    const avgProgress =
      goals.reduce((sum, goal) => sum + getMilestoneProgressPercent(goal), 0) / goals.length;
    return Math.round(avgProgress);
  }, [goals]);

  const canViewAll = sortedGoals.length > HOME_PREVIEW_COUNT;

  const confirmDelete = (goalId: string, title: string) => {
    appAlert('Cancel user goal?', `Cancel "${title}" for this customer?`, [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Cancel goal',
        style: 'destructive',
        onPress: async () => {
          if (!authToken) return;
          try {
            setDeletingGoalId(goalId);
            await cancelUserMilestoneRequest(authToken, goalId);
            onRefresh?.();
          } catch (error: any) {
            appAlert('Cancel failed', error?.message || 'Unable to cancel this user goal.');
          } finally {
            setDeletingGoalId(null);
          }
        },
      },
    ]);
  };
  // Personal goal delete is not shown on Home:
  // await deleteMerchantGoalRequest(authToken, goalId);

  return (
    <View style={[styles.container, embedded && styles.containerEmbedded]}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionTitleRow}>
          <MaterialCommunityIcons name="bullseye-arrow" size={16} color={colors.primary} />
          <Text style={styles.sectionTitle}>User Goals</Text>
        </View>
        <TouchableOpacity style={styles.newLink} activeOpacity={0.85} onPress={onCreateGoalPress}>
          <MaterialCommunityIcons name="plus" size={14} color="#3B82F6" />
          <Text style={styles.newLinkText}>New goal</Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.tasksCard}>
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.loadingText}>Loading goals...</Text>
          </View>
        </View>
      ) : sortedGoals.length === 0 ? (
        <TouchableOpacity style={styles.tasksCard} activeOpacity={0.9} onPress={onCreateGoalPress}>
          <View style={styles.emptyRow}>
            <MaterialCommunityIcons name="flag-checkered" size={20} color={colors.primary} />
            <Text style={styles.emptyLabel}>No user goals yet</Text>
          </View>
          <Text style={styles.emptyHint}>Tap to add a goal for a customer</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.tasksCard}>
          {visibleGoals.map((goal) => (
            <GoalRow
              key={goal._id}
              goal={goal}
              isDeleting={deletingGoalId === goal._id}
              onOpen={() => onOpenGoal?.(goal)}
              onDelete={() => confirmDelete(goal._id, goal.title)}
            />
          ))}

          <View style={styles.progressSection}>
            <Text style={styles.overallLabel}>Overall progress</Text>
            <View style={styles.progressContainer}>
              <View style={[styles.progressFill, { width: `${Math.min(overallPercent, 100)}%` }]} />
            </View>
            <Text style={styles.progressPercent}>
              {overallPercent}% complete · {completedCount}/{goals.length} goals done
            </Text>
          </View>

          {canViewAll ? (
            <TouchableOpacity
              style={styles.viewTasksBtn}
              activeOpacity={0.85}
              onPress={() => setShowAll((prev) => !prev)}
            >
              <Text style={styles.viewTasksText}>{showAll ? 'Show Less' : 'View All Goals'}</Text>
              <Feather name={showAll ? 'chevron-up' : 'arrow-right'} size={14} color="#3B82F6" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.viewTasksBtn} activeOpacity={0.85} onPress={onCreateGoalPress}>
              <Text style={styles.viewTasksText}>Add another goal</Text>
              <Feather name="arrow-right" size={14} color="#3B82F6" />
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
};

export default MyPersonalGoalsSection;

const styles = StyleSheet.create({
  container: {
    marginTop: 4,
    marginBottom: 8,
  },
  containerEmbedded: {
    marginTop: 16,
    marginBottom: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
    marginBottom: 10,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1B202D',
  },
  newLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  newLinkText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#3B82F6',
  },
  tasksCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: { elevation: 2 },
    }),
  },
  loadingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 20,
  },
  loadingText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  emptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  emptyLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1B202D',
  },
  emptyHint: {
    fontSize: 11,
    color: colors.lightGray,
    fontWeight: '500',
    marginLeft: 30,
  },
  goalBlock: {
    marginBottom: 14,
  },
  taskTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  taskLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    flex: 1,
  },
  taskRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  taskLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1B202D',
    flex: 1,
    lineHeight: 17,
  },
  taskLabelCompleted: {
    color: '#D1D5DB',
    textDecorationLine: 'line-through',
  },
  taskAction: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#3B82F6',
  },
  deleteBtn: {
    padding: 2,
  },
  goalProgressTrack: {
    height: 5,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    overflow: 'hidden',
    marginLeft: 27,
  },
  goalProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  goalProgressMeta: {
    marginLeft: 27,
    marginTop: 4,
    fontSize: 10,
    fontWeight: '600',
    color: '#94A3B8',
  },
  progressSection: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  overallLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  progressContainer: {
    height: 6,
    backgroundColor: '#F1F5F9',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 6,
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.black,
    borderRadius: 3,
  },
  progressPercent: {
    fontSize: 11,
    fontWeight: 'bold',
    color: colors.lightGray,
    textAlign: 'right',
  },
  viewTasksBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    gap: 6,
  },
  viewTasksText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#3B82F6',
  },
});
