import AsyncStorage from '@react-native-async-storage/async-storage';
import { MerchantGoal } from '../services/goalApi';
import { QuestDashboardItem } from '../services/questApi';
import { MerchantAnalyticsSummary, MerchantOffer } from '../services/merchantApi';

const CACHE_PREFIX = 'home_dashboard_cache_v1';

export type CachedActiveOffer = {
  offer: MerchantOffer;
  claimsCount: number;
};

export type HomeDashboardCache = {
  analyticsSummary: MerchantAnalyticsSummary | null;
  metricsPeriod: string;
  rewardQuests: QuestDashboardItem[];
  merchantGoals: MerchantGoal[];
  walletBalance: number;
  activeOffers: CachedActiveOffer[];
  updatedAt: number;
};

const buildKey = (userId: string) => `${CACHE_PREFIX}_${userId}`;

export const loadHomeDashboardCache = async (userId?: string | null): Promise<HomeDashboardCache | null> => {
  if (!userId) return null;
  try {
    const raw = await AsyncStorage.getItem(buildKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as HomeDashboardCache;
  } catch {
    return null;
  }
};

export const saveHomeDashboardCache = async (userId: string, payload: HomeDashboardCache) => {
  try {
    await AsyncStorage.setItem(buildKey(userId), JSON.stringify(payload));
  } catch {
    // ignore cache write errors
  }
};

export const mergeHomeDashboardCache = async (
  userId: string,
  partial: Partial<Omit<HomeDashboardCache, 'updatedAt'>>,
) => {
  const existing = (await loadHomeDashboardCache(userId)) || {
    analyticsSummary: null,
    metricsPeriod: 'Today',
    rewardQuests: [],
    merchantGoals: [],
    walletBalance: 0,
    activeOffers: [],
    updatedAt: 0,
  };

  await saveHomeDashboardCache(userId, {
    ...existing,
    ...partial,
    updatedAt: Date.now(),
  });
};
