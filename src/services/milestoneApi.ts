import { apiRequest } from './apiClient';
import { MERCHANT_API_BASE } from '../config/env';

const MILESTONES_API_BASE = `${MERCHANT_API_BASE}/milestones`;

export type MilestoneActionType = 'REDEEM' | 'CLAIM' | 'OFFER_CLICK' | 'FOOTFALL_VISIT';

export type MilestoneStatus =
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CLAIMED'
  | 'CANCELLED'
  | 'EXPIRED'
  | string;

export type MilestoneEligibleUser = {
  userId: string;
  name: string;
  phone: string;
  totalRedemptions: number;
  totalClaims: number;
  lastInteractionAt?: string;
};

export type MilestoneUser = {
  _id?: string;
  name?: string;
  phone?: string;
  email?: string;
  profileImage?: string | null;
};

export type UserMilestone = {
  _id: string;
  merchantId?: string;
  shopId?: string | null;
  userId: string;
  title: string;
  actionType: MilestoneActionType | string;
  targetCount: number;
  currentCount: number;
  progressPercentage?: number;
  rewardDescription: string;
  rewardClaimCode?: string | null;
  status: MilestoneStatus;
  completedAt?: string | null;
  claimedAt?: string | null;
  expiresAt?: string;
  createdAt?: string;
  updatedAt?: string;
  user?: MilestoneUser;
  shop?: Record<string, unknown> | null;
};

export type MilestoneMetrics = {
  total: number;
  inProgress: number;
  completed: number;
  claimed: number;
  cancelled: number;
  expired: number;
};

export type CreatedMilestonesResponse = {
  success: boolean;
  metrics?: MilestoneMetrics;
  total?: number;
  page?: number;
  totalPages?: number;
  data?: UserMilestone[];
  message?: string;
};

const normalizeEligibleUser = (entry: Record<string, any>): MilestoneEligibleUser => ({
  userId: String(entry.userId || entry._id || ''),
  name: String(entry.name || 'Customer'),
  phone: String(entry.phone || ''),
  totalRedemptions: Number(entry.totalRedemptions ?? 0),
  totalClaims: Number(entry.totalClaims ?? 0),
  lastInteractionAt: entry.lastInteractionAt,
});

export const normalizeMilestoneActionType = (value?: string): MilestoneActionType | string => {
  const normalized = String(value || '').trim().toUpperCase();
  if (normalized === 'CLICK') return 'OFFER_CLICK';
  if (normalized === 'FOOTFALL') return 'FOOTFALL_VISIT';
  return normalized || 'CLAIM';
};

const normalizeMilestone = (entry: Record<string, any>): UserMilestone => ({
  _id: String(entry._id || ''),
  merchantId: entry.merchantId,
  shopId: entry.shopId ?? null,
  userId: String(entry.userId || entry.user?._id || ''),
  title: String(entry.title || 'User task'),
  actionType: normalizeMilestoneActionType(entry.actionType),
  targetCount: Number(entry.targetCount ?? 0),
  currentCount: Number(entry.currentCount ?? 0),
  progressPercentage:
    typeof entry.progressPercentage === 'number'
      ? entry.progressPercentage
      : undefined,
  rewardDescription: String(entry.rewardDescription || ''),
  rewardClaimCode: entry.rewardClaimCode ?? null,
  status: String(entry.status || 'IN_PROGRESS'),
  completedAt: entry.completedAt ?? null,
  claimedAt: entry.claimedAt ?? null,
  expiresAt: entry.expiresAt,
  createdAt: entry.createdAt,
  updatedAt: entry.updatedAt,
  user: entry.user,
  shop: entry.shop ?? null,
});

const normalizeMetrics = (metrics?: Record<string, any>): MilestoneMetrics => ({
  total: Number(metrics?.total ?? 0),
  inProgress: Number(metrics?.inProgress ?? 0),
  completed: Number(metrics?.completed ?? 0),
  claimed: Number(metrics?.claimed ?? 0),
  cancelled: Number(metrics?.cancelled ?? 0),
  expired: Number(metrics?.expired ?? 0),
});

const extractList = <T>(response: Record<string, any>, mapper: (entry: Record<string, any>) => T): T[] => {
  if (Array.isArray(response.data)) {
    return response.data.map((entry) => mapper(entry as Record<string, any>));
  }
  return [];
};

export const fetchEligibleMilestoneUsersRequest = (token: string) =>
  apiRequest<{ success: boolean; count?: number; data?: MilestoneEligibleUser[]; message?: string }>(
    `${MILESTONES_API_BASE}/eligible-users`,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    data: extractList(response as Record<string, any>, normalizeEligibleUser),
  }));

export const fetchCreatedMerchantMilestonesRequest = (
  token: string,
  params?: { page?: number; limit?: number; status?: string },
) => {
  const query = new URLSearchParams();
  if (params?.page) query.append('page', String(params.page));
  if (params?.limit) query.append('limit', String(params.limit));
  if (params?.status) query.append('status', params.status);
  const suffix = query.toString() ? `?${query.toString()}` : '';

  return apiRequest<CreatedMilestonesResponse>(`${MILESTONES_API_BASE}/created${suffix}`, {
    method: 'GET',
    token,
  }).then((response) => ({
    ...response,
    metrics: normalizeMetrics(response.metrics as Record<string, any> | undefined),
    data: extractList(response as Record<string, any>, normalizeMilestone),
  }));
};

/** @deprecated Use fetchCreatedMerchantMilestonesRequest */
export const fetchMerchantMilestonesRequest = (token: string) =>
  fetchCreatedMerchantMilestonesRequest(token);

export const fetchMerchantMilestoneByIdRequest = (token: string, milestoneId: string) =>
  apiRequest<{ success: boolean; data?: UserMilestone; message?: string }>(
    `${MILESTONES_API_BASE}/${milestoneId}`,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    data: response.data ? normalizeMilestone(response.data as Record<string, any>) : undefined,
  }));

export const cancelUserMilestoneRequest = (token: string, milestoneId: string) =>
  apiRequest<{ success: boolean; message?: string; data?: UserMilestone }>(
    `${MILESTONES_API_BASE}/${milestoneId}/cancel`,
    { method: 'PATCH', token },
  ).then((response) => ({
    ...response,
    data: response.data ? normalizeMilestone(response.data as Record<string, any>) : undefined,
  }));

export const createUserMilestoneRequest = (
  token: string,
  params: {
    userIds: string[];
    title: string;
    targetCount: number;
    rewardDescription: string;
    expiryDays: number;
    actionType: MilestoneActionType | string;
    product_id?: string[];
  },
) =>
  apiRequest<{ success: boolean; message?: string; data?: UserMilestone[] }>(`${MILESTONES_API_BASE}/create`, {
    method: 'POST',
    token,
    body: {
      userIds: params.userIds,
      title: params.title.trim(),
      targetCount: params.targetCount,
      rewardDescription: params.rewardDescription.trim(),
      expiryDays: params.expiryDays,
      actionType: normalizeMilestoneActionType(params.actionType),
      ...(params.product_id?.length ? { product_id: params.product_id } : {}),
    },
  }).then((response) => ({
    ...response,
    data: Array.isArray(response.data)
      ? response.data.map((entry) => normalizeMilestone(entry as Record<string, any>))
      : [],
  }));
