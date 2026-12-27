import { apiRequest } from './apiClient';
import { API_ROOT } from '../config/env';

const LEAGUE_API_BASE = `${API_ROOT}/league`;

export type LeagueTier = {
  _id: string;
  name: string;
  tierRank: number;
  minPointsRequired: number;
  badgeIcon?: string;
  themeColor?: string;
  description?: string;
  cycleType?: string;
  startDate?: string | null;
  endDate?: string | null;
  perks?: string[];
  is_active?: boolean;
};

export type LeagueTask = {
  taskId: string;
  title: string;
  description?: string;
  metricType: string;
  targetValue: number;
  pointsReward: number;
  currentCount: number;
  isCompleted: boolean;
};

export type MerchantLeagueDashboard = {
  totalPoints: number;
  currentLeague: LeagueTier | null;
  nextLeague: LeagueTier | null;
  pointsToNextLeague: number;
  merchantStats: Record<string, number>;
  tasks: LeagueTask[];
};

export type LeagueLeaderboardEntry = {
  _id: string;
  merchantId: {
    _id: string;
    name?: string;
    email?: string;
  };
  currentLeagueId: {
    _id: string;
    name?: string;
    badgeIcon?: string;
    themeColor?: string;
  };
  totalPoints: number;
  lastPromotedAt?: string;
  createdAt?: string;
  updatedAt?: string;
};

export const fetchMerchantLeagueDashboardRequest = (token: string) =>
  apiRequest<{ success: boolean; data?: MerchantLeagueDashboard; message?: string }>(
    `${LEAGUE_API_BASE}/merchant/dashboard`,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    data: response.data
      ? {
          totalPoints: Number(response.data.totalPoints ?? 0),
          currentLeague: response.data.currentLeague || null,
          nextLeague: response.data.nextLeague || null,
          pointsToNextLeague: Number(response.data.pointsToNextLeague ?? 0),
          merchantStats: response.data.merchantStats || {},
          tasks: Array.isArray(response.data.tasks) ? response.data.tasks : [],
        }
      : undefined,
  }));

export const fetchMerchantLeagueLeaderboardRequest = (token: string) =>
  apiRequest<{ success: boolean; total?: number; data?: LeagueLeaderboardEntry[]; message?: string }>(
    `${LEAGUE_API_BASE}/merchant/leaderboard`,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    data: Array.isArray(response.data) ? response.data : [],
    total: Number(response.total ?? response.data?.length ?? 0),
  }));

const normalizeLeagueTier = (entry: Record<string, unknown>): LeagueTier => ({
  _id: String(entry._id || ''),
  name: String(entry.name || 'League'),
  tierRank: Number(entry.tierRank ?? 0),
  minPointsRequired: Number(entry.minPointsRequired ?? 0),
  badgeIcon: entry.badgeIcon ? String(entry.badgeIcon) : undefined,
  themeColor: entry.themeColor ? String(entry.themeColor) : undefined,
  description: entry.description ? String(entry.description) : undefined,
  cycleType: entry.cycleType ? String(entry.cycleType) : undefined,
  startDate: (entry.startDate as string | null) ?? null,
  endDate: (entry.endDate as string | null) ?? null,
  perks: Array.isArray(entry.perks) ? entry.perks.map(String) : [],
  is_active: entry.is_active !== false,
});

export const fetchLeagueTiersRequest = (token?: string) =>
  apiRequest<{ success: boolean; total?: number; data?: LeagueTier[]; message?: string }>(
    LEAGUE_API_BASE,
    { method: 'GET', token },
  ).then((response) => {
    const raw = Array.isArray(response.data) ? response.data : [];
    const tiers = raw
      .map((entry) => normalizeLeagueTier(entry as Record<string, unknown>))
      .filter((tier) => tier._id && tier.is_active !== false)
      .sort((a, b) => Number(a.tierRank) - Number(b.tierRank));
    return {
      ...response,
      data: tiers,
      total: Number(response.total ?? tiers.length),
    };
  });

