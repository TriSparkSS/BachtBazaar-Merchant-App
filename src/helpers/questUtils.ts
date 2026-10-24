import { QuestDashboardItem } from '../services/questApi';

type QuestVisuals = {
  icon: string;
  color: string;
  iconBg: string;
};

export type QuestRewardViewModel = {
  questId: string;
  icon: string;
  title: string;
  progress: string;
  count: string;
  daysLeft: string;
  color: string;
  iconBg: string;
  percent: number;
  completed: boolean;
  rewardCoins: number;
};

export const getQuestProgressPercent = (quest: QuestDashboardItem) => {
  if (quest.isCompleted) return 100;
  if (!quest.targetValue) return 0;
  return Math.min(100, Math.round((quest.currentProgress / quest.targetValue) * 100));
};

export const getQuestDaysLeftLabel = (endDate?: string) => {
  if (!endDate) return '';

  const end = new Date(endDate);
  if (Number.isNaN(end.getTime())) return '';

  const diffMs = end.getTime() - Date.now();
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (days <= 0) return 'Ends today';
  if (days === 1) return '1 day left';
  return `${days} days left`;
};

export const getQuestVisuals = (quest: QuestDashboardItem): QuestVisuals => {
  const metric = quest.metricType.toUpperCase();
  const offerType = quest.offerTypeConstraint.toUpperCase();

  if (metric === 'OFFERS_CREATED') {
    if (offerType === 'BANNER') {
      return { icon: 'image-outline', color: '#3B82F6', iconBg: '#EFF6FF' };
    }
    return { icon: 'ticket-outline', color: '#2563EB', iconBg: '#EFF6FF' };
  }

  if (metric === 'TOTAL_LOGINS') {
    return { icon: 'login', color: '#0D9488', iconBg: '#F0FDFA' };
  }

  if (metric === 'OFFER_VIEWS') {
    return { icon: 'eye-outline', color: '#16A34A', iconBg: '#ECFDF3' };
  }

  if (metric === 'QR_SCANS') {
    return { icon: 'qrcode-scan', color: '#7C3AED', iconBg: '#F5F3FF' };
  }

  if (metric === 'CUSTOMER_VISITS') {
    return { icon: 'walk', color: '#0D9488', iconBg: '#F0FDFA' };
  }

  if (quest.timeframeType === 'WEEKLY') {
    return { icon: 'calendar-week', color: '#EA580C', iconBg: '#FFF7ED' };
  }

  return { icon: 'gift-outline', color: '#16A34A', iconBg: '#ECFDF3' };
};

export const mapQuestToRewardItem = (quest: QuestDashboardItem): QuestRewardViewModel => {
  const visuals = getQuestVisuals(quest);
  const percent = getQuestProgressPercent(quest);
  const daysLeft = getQuestDaysLeftLabel(quest.timeframeBounds?.endDate);
  const coinLabel = quest.rewardCoins ? `${quest.rewardCoins} coins` : '';
  const timeframeLabel = quest.timeframeType ? quest.timeframeType.toLowerCase() : '';

  return {
    questId: quest.questId,
    icon: visuals.icon,
    title: quest.title,
    progress: `${percent}%`,
    count: `${quest.currentProgress}/${quest.targetValue}`,
    daysLeft: [coinLabel, daysLeft || timeframeLabel].filter(Boolean).join(' · '),
    color: visuals.color,
    iconBg: visuals.iconBg,
    percent,
    completed: quest.isCompleted,
    rewardCoins: quest.rewardCoins,
  };
};

export const getQuestTipMessage = (quests: QuestDashboardItem[]) => {
  const incomplete = quests.filter((quest) => !quest.isCompleted);

  if (!quests.length) {
    return 'New reward quests will appear here soon.';
  }

  if (!incomplete.length) {
    return 'All quests completed! Check back for new rewards.';
  }

  const remainingCoins = incomplete.reduce((sum, quest) => sum + quest.rewardCoins, 0);
  const questLabel = incomplete.length === 1 ? 'quest' : 'quests';

  return `Complete ${incomplete.length} more ${questLabel} to earn ${remainingCoins} coins`;
};
