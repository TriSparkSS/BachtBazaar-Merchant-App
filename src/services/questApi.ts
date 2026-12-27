import { apiRequest } from './apiClient';
import { API_ROOT } from '../config/env';

const QUESTS_API_BASE = `${API_ROOT}/quests`;

export type QuestTimeframeType = 'DAILY' | 'WEEKLY' | 'MONTHLY' | string;

export type QuestMetricType =
  | 'OFFERS_CREATED'
  | 'TOTAL_LOGINS'
  | 'OFFER_VIEWS'
  | 'QR_SCANS'
  | 'CUSTOMER_VISITS'
  | string;

export type QuestOfferTypeConstraint = 'ALL' | 'BANNER' | 'CALENDAR' | string;

export type QuestDashboardItem = {
  questId: string;
  title: string;
  description?: string;
  timeframeType: QuestTimeframeType;
  metricType: QuestMetricType;
  offerTypeConstraint: QuestOfferTypeConstraint;
  targetValue: number;
  rewardCoins: number;
  validityDays: number;
  currentProgress: number;
  isCompleted: boolean;
  timeframeBounds?: {
    startDate?: string;
    endDate?: string;
  };
};

const normalizeQuest = (entry: Record<string, any>): QuestDashboardItem => ({
  questId: String(entry.questId || entry._id || ''),
  title: String(entry.title || 'Quest'),
  description: entry.description ? String(entry.description) : undefined,
  timeframeType: String(entry.timeframeType || 'DAILY'),
  metricType: String(entry.metricType || ''),
  offerTypeConstraint: String(entry.offerTypeConstraint || 'ALL'),
  targetValue: Number(entry.targetValue ?? 0),
  rewardCoins: Number(entry.rewardCoins ?? 0),
  validityDays: Number(entry.validityDays ?? 0),
  currentProgress: Number(entry.currentProgress ?? 0),
  isCompleted: Boolean(entry.isCompleted),
  timeframeBounds: entry.timeframeBounds
    ? {
        startDate: entry.timeframeBounds.startDate,
        endDate: entry.timeframeBounds.endDate,
      }
    : undefined,
});

const extractQuests = (response: Record<string, any>) => {
  if (Array.isArray(response.data)) return response.data;
  if (Array.isArray(response.data?.data)) return response.data.data;
  if (Array.isArray(response.quests)) return response.quests;
  return [];
};

export const fetchQuestDashboardRequest = (token: string) =>
  apiRequest<{ success: boolean; data?: QuestDashboardItem[]; message?: string }>(
    `${QUESTS_API_BASE}/dashboard/`,
    { method: 'GET', token },
  ).then((response) => {
    const raw = extractQuests(response as Record<string, any>);
    return {
      ...response,
      data: raw.map((entry) => normalizeQuest(entry as Record<string, any>)),
    };
  });
