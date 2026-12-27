import { apiRequest } from './apiClient';
import { MERCHANT_API_BASE } from '../config/env';

const GOALS_API_BASE = `${MERCHANT_API_BASE}/goals`;

export type MerchantGoalMetricType =
  | 'PRODUCTS_CREATED'
  | 'SERVICES_CREATED'
  | 'OFFERS_CREATED'
  | 'CLAIMS_HANDLED'
  | 'REDEMPTIONS_COMPLETED'
  | 'CONSECUTIVE_DAILY_LOGINS'
  | 'TOTAL_LOGINS'
  | 'STORE_VIEWS'
  | string;

export type MerchantGoalOfferConstraint = 'ALL' | 'BANNER' | string;

export type MerchantGoal = {
  _id: string;
  merchantId?: string;
  title: string;
  metricType: MerchantGoalMetricType;
  offerTypeConstraint?: MerchantGoalOfferConstraint;
  targetValue: number;
  timeframeType?: string;
  startDate?: string;
  endDate?: string;
  currentProgress?: number;
  progressPercentage?: number;
  isCompleted: boolean;
  completedAt?: string | null;
  is_active?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

const normalizeGoal = (entry: Record<string, any>): MerchantGoal => ({
  _id: String(entry._id || ''),
  merchantId: entry.merchantId,
  title: String(entry.title || 'Goal'),
  metricType: String(entry.metricType || ''),
  offerTypeConstraint: entry.offerTypeConstraint ? String(entry.offerTypeConstraint) : undefined,
  targetValue: Number(entry.targetValue ?? 0),
  timeframeType: entry.timeframeType,
  startDate: entry.startDate,
  endDate: entry.endDate,
  currentProgress: Number(entry.currentProgress ?? 0),
  progressPercentage: Number(entry.progressPercentage ?? 0),
  isCompleted: Boolean(entry.isCompleted),
  completedAt: entry.completedAt,
  is_active: entry.is_active,
  createdAt: entry.createdAt,
  updatedAt: entry.updatedAt,
});

const extractGoals = (response: Record<string, any>) => {
  if (Array.isArray(response.data)) return response.data;
  if (Array.isArray(response.data?.data)) return response.data.data;
  if (Array.isArray(response.goals)) return response.goals;
  return [];
};

export const fetchMerchantGoalsRequest = (token: string) =>
  apiRequest<{ success: boolean; total?: number; data?: MerchantGoal[]; message?: string }>(
    GOALS_API_BASE,
    { method: 'GET', token },
  ).then((response) => {
    const raw = extractGoals(response as Record<string, any>);
    return {
      ...response,
      data: raw.map((entry) => normalizeGoal(entry as Record<string, any>)),
    };
  });

export const createMerchantGoalRequest = (
  token: string,
  params: {
    title: string;
    metricType: string;
    targetValue: number;
    timeframeType?: string;
    offerTypeConstraint?: string;
    startDate?: string;
    endDate?: string;
  },
) => {
  const body = new URLSearchParams();
  body.append('title', params.title.trim());
  body.append('metricType', params.metricType);
  body.append('targetValue', String(params.targetValue));
  const timeframeType = String(params.timeframeType || 'DAILY').trim().toUpperCase();
  body.append('timeframeType', timeframeType);
  if (params.offerTypeConstraint) {
    body.append('offerTypeConstraint', params.offerTypeConstraint);
  }
  if (params.startDate) {
    body.append('startDate', params.startDate);
  }
  if (params.endDate) {
    body.append('endDate', params.endDate);
  }

  return apiRequest<{ success: boolean; message?: string; data?: MerchantGoal }>(GOALS_API_BASE, {
    method: 'POST',
    token,
    isUrlEncoded: true,
    body: body.toString(),
  }).then((response) => ({
    ...response,
    data: response.data ? normalizeGoal(response.data as Record<string, any>) : undefined,
  }));
};

export const deleteMerchantGoalRequest = (token: string, goalId: string) =>
  apiRequest<{ success: boolean; message?: string }>(`${GOALS_API_BASE}/${goalId}`, {
    method: 'DELETE',
    token,
  });
