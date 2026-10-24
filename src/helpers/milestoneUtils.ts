import {
  MilestoneActionType,
  normalizeMilestoneActionType,
  UserMilestone,
} from '../services/milestoneApi';

export const MILESTONE_ACTION_OPTIONS: Array<{
  label: string;
  value: MilestoneActionType;
  hint: string;
}> = [
  { label: 'Offer Claims', value: 'CLAIM', hint: 'Customer must claim offers' },
  { label: 'Offer Redeems', value: 'REDEEM', hint: 'Customer must redeem offers' },
  { label: 'Offer Clicks', value: 'OFFER_CLICK', hint: 'Customer must click offers' },
  { label: 'Store Footfall', value: 'FOOTFALL_VISIT', hint: 'Customer must visit your store' },
];

export const getMilestoneActionLabel = (actionType?: string) => {
  const normalized = normalizeMilestoneActionType(actionType);
  return (
    MILESTONE_ACTION_OPTIONS.find((option) => option.value === normalized)?.label ||
    normalized ||
    'Task'
  );
};

export const getMilestoneProgressPercent = (milestone: UserMilestone) => {
  if (typeof milestone.progressPercentage === 'number') {
    return Math.max(0, Math.min(100, Math.round(milestone.progressPercentage)));
  }
  const target = Math.max(milestone.targetCount || 0, 1);
  const current = Math.min(Math.max(milestone.currentCount || 0, 0), target);
  return Math.round((current / target) * 100);
};

export const getMilestoneStatusStyle = (status?: string) => {
  const normalized = (status || '').toUpperCase();
  if (normalized === 'COMPLETED') {
    return { bg: '#DCFCE7', text: '#15803D', label: 'Completed' };
  }
  if (normalized === 'CLAIMED') {
    return { bg: '#DCFCE7', text: '#15803D', label: 'Reward Claimed' };
  }
  if (normalized === 'CANCELLED') {
    return { bg: '#F1F5F9', text: '#475569', label: 'Cancelled' };
  }
  if (normalized === 'EXPIRED') {
    return { bg: '#FEE2E2', text: '#B91C1C', label: 'Expired' };
  }
  return { bg: '#EFF6FF', text: '#1D4ED8', label: 'In Progress' };
};

export const canCancelMilestone = (status?: string) =>
  String(status || '').toUpperCase() === 'IN_PROGRESS';

export const formatMilestoneDate = (value?: string | null) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const formatMilestoneDateTime = (value?: string | null) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const getMilestoneDaysLeft = (expiresAt?: string) => {
  if (!expiresAt) return null;
  const end = new Date(expiresAt);
  if (Number.isNaN(end.getTime())) return null;
  const diffMs = end.getTime() - Date.now();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  if (days < 0) return 'Expired';
  if (days === 0) return 'Ends today';
  if (days === 1) return '1 day left';
  return `${days} days left`;
};

export const formatRelativeTime = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / (1000 * 60));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return formatMilestoneDate(value);
};
