import AsyncStorage from '@react-native-async-storage/async-storage';

export type MerchantPlanId = 'smart_start' | 'growth' | 'pro';

export const MERCHANT_PLANS: Array<{
  id: MerchantPlanId;
  label: string;
  shortLabel: string;
  icon: string;
  color: string;
}> = [
  { id: 'smart_start', label: 'Smart Start', shortLabel: 'START', icon: 'sprout', color: '#16A34A' },
  { id: 'growth', label: 'Growth', shortLabel: 'GROWTH', icon: 'chart-line-variant', color: '#7C3AED' },
  { id: 'pro', label: 'Pro', shortLabel: 'PRO', icon: 'crown', color: '#C8962E' },
];

const STORAGE_KEY = 'merchant_home_plan_v1';

export const loadMerchantPlan = async (): Promise<MerchantPlanId> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw === 'smart_start' || raw === 'growth' || raw === 'pro') return raw;
  } catch {
    // Keep the default plan when storage is unavailable.
  }
  return 'pro';
};

export const saveMerchantPlan = async (plan: MerchantPlanId) => {
  await AsyncStorage.setItem(STORAGE_KEY, plan);
};
