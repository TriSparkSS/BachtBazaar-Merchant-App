import { MerchantGoal, MerchantGoalMetricType } from '../services/goalApi';
import { QuestRewardViewModel } from './questUtils';

export type GoalOption = {
  label: string;
  value: string;
};

export const METRIC_TYPE_OPTIONS: GoalOption[] = [
  { label: 'Products Created Target', value: 'PRODUCTS_CREATED' },
  { label: 'Services Created Target', value: 'SERVICES_CREATED' },
  { label: 'Offers Created Target', value: 'OFFERS_CREATED' },
  { label: 'Claims Handled Target', value: 'CLAIMS_HANDLED' },
  { label: 'Redemptions Completed Target', value: 'REDEMPTIONS_COMPLETED' },
  { label: 'Consecutive Daily Login Streak Target', value: 'CONSECUTIVE_DAILY_LOGINS' },
  { label: 'Total Accumulated Logins Target', value: 'TOTAL_LOGINS' },
  { label: 'Store Views Target', value: 'STORE_VIEWS' },
];

export const OFFER_CONSTRAINT_OPTIONS: GoalOption[] = [
  { label: 'All Offer Types (Banner & Calendar)', value: 'ALL' },
  { label: 'Banner Offers Only', value: 'BANNER' },
];

export const TIMEFRAME_TYPE_OPTIONS: GoalOption[] = [
  { label: 'Daily Quest (Resets Every Midnight)', value: 'DAILY' },
  { label: 'Weekly Quest (Resets Every Monday)', value: 'WEEKLY' },
  { label: 'Monthly Quest (Resets 1st of Month)', value: 'MONTHLY' },
  { label: 'Custom Fixed Date Range', value: 'CUSTOM' },
];

export const metricRequiresOfferConstraint = (metricType: string) =>
  metricType.toUpperCase() === 'OFFERS_CREATED';

export const getMetricTypeLabel = (metricType: string) =>
  METRIC_TYPE_OPTIONS.find((option) => option.value === metricType.toUpperCase())?.label || metricType;

export const getOfferConstraintLabel = (constraint?: string) =>
  OFFER_CONSTRAINT_OPTIONS.find((option) => option.value === String(constraint || '').toUpperCase())?.label ||
  constraint ||
  '';

export const getTimeframeTypeLabel = (timeframeType?: string) =>
  TIMEFRAME_TYPE_OPTIONS.find((option) => option.value === String(timeframeType || '').toUpperCase())?.label ||
  (timeframeType ? timeframeType.toLowerCase() : '');

export const isCustomTimeframe = (timeframeType: string) =>
  timeframeType.toUpperCase() === 'CUSTOM';

export const parseGoalDateInput = (value: string) => {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const date = new Date(`${trimmed}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatGoalDateInput = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getGoalProgressPercent = (goal: MerchantGoal) => {
  if (goal.isCompleted) return 100;
  if (goal.progressPercentage != null) return Math.min(100, Math.round(goal.progressPercentage));
  if (!goal.targetValue) return 0;
  return Math.min(100, Math.round(((goal.currentProgress ?? 0) / goal.targetValue) * 100));
};

export const getGoalDaysLeftLabel = (endDate?: string) => {
  if (!endDate) return '';

  const end = new Date(endDate);
  if (Number.isNaN(end.getTime())) return '';

  const diffMs = end.getTime() - Date.now();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (days <= 0) return 'Ends today';
  if (days === 1) return '1 day left';
  return `${days} days left`;
};

export const getGoalVisuals = (goal: MerchantGoal) => {
  const metric = goal.metricType.toUpperCase();
  const offerType = String(goal.offerTypeConstraint || 'ALL').toUpperCase();

  if (metric === 'PRODUCTS_CREATED') {
    return { icon: 'package-variant', color: '#16A34A', iconBg: '#ECFDF3' };
  }
  if (metric === 'SERVICES_CREATED') {
    return { icon: 'room-service-outline', color: '#0D9488', iconBg: '#F0FDFA' };
  }
  if (metric === 'OFFERS_CREATED') {
    if (offerType === 'BANNER') {
      return { icon: 'image-outline', color: '#3B82F6', iconBg: '#EFF6FF' };
    }
    return { icon: 'ticket-outline', color: '#2563EB', iconBg: '#EFF6FF' };
  }
  if (metric === 'CLAIMS_HANDLED') {
    return { icon: 'hand-heart-outline', color: '#EA580C', iconBg: '#FFF7ED' };
  }
  if (metric === 'REDEMPTIONS_COMPLETED') {
    return { icon: 'ticket-confirmation-outline', color: '#2563EB', iconBg: '#EFF6FF' };
  }
  if (metric === 'CONSECUTIVE_DAILY_LOGINS') {
    return { icon: 'calendar-check-outline', color: '#7C3AED', iconBg: '#F5F3FF' };
  }
  if (metric === 'TOTAL_LOGINS') {
    return { icon: 'login', color: '#0D9488', iconBg: '#F0FDFA' };
  }
  if (metric === 'STORE_VIEWS') {
    return { icon: 'eye-outline', color: '#16A34A', iconBg: '#ECFDF3' };
  }

  return { icon: 'bullseye-arrow', color: '#2563EB', iconBg: '#EFF6FF' };
};

export const mapGoalToRewardItem = (goal: MerchantGoal): QuestRewardViewModel & { goalId: string } => {
  const visuals = getGoalVisuals(goal);
  const percent = getGoalProgressPercent(goal);
  const daysLeft = getGoalDaysLeftLabel(goal.endDate);
  const timeframeLabel = getTimeframeTypeLabel(goal.timeframeType) || (goal.timeframeType ? goal.timeframeType.toLowerCase() : 'monthly');
  const constraintLabel = metricRequiresOfferConstraint(goal.metricType)
    ? getOfferConstraintLabel(goal.offerTypeConstraint)
    : '';

  return {
    questId: goal._id,
    goalId: goal._id,
    icon: visuals.icon,
    title: goal.title,
    progress: `${percent}%`,
    count: `${goal.currentProgress ?? 0}/${goal.targetValue}`,
    daysLeft: [constraintLabel, daysLeft || timeframeLabel].filter(Boolean).join(' · '),
    color: visuals.color,
    iconBg: visuals.iconBg,
    percent,
    completed: goal.isCompleted,
    rewardCoins: 0,
  };
};

export const getGoalTipMessage = (goals: MerchantGoal[]) => {
  const incomplete = goals.filter((goal) => !goal.isCompleted);

  if (!goals.length) {
    return 'Create a personal goal to track your shop growth.';
  }

  if (!incomplete.length) {
    return 'All personal goals completed. Set a new target to keep growing.';
  }

  return `You have ${incomplete.length} active goal${incomplete.length === 1 ? '' : 's'}. Keep going!`;
};

export const findMetricOption = (metricType: MerchantGoalMetricType) =>
  METRIC_TYPE_OPTIONS.find((option) => option.value === metricType.toUpperCase());
