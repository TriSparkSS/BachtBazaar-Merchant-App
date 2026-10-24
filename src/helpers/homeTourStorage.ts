import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_PREFIX = 'merchant_home_tour_completed_v1';

const buildKey = (userId: string) => `${STORAGE_PREFIX}_${userId}`;

export const isHomeTourCompleted = async (userId?: string | null) => {
  if (!userId) return true;
  try {
    const value = await AsyncStorage.getItem(buildKey(userId));
    return value === '1';
  } catch {
    return false;
  }
};

export const markHomeTourCompleted = async (userId?: string | null) => {
  if (!userId) return;
  try {
    await AsyncStorage.setItem(buildKey(userId), '1');
  } catch {
    // ignore persistence errors
  }
};

export const resetHomeTourCompleted = async (userId?: string | null) => {
  if (!userId) return;
  try {
    await AsyncStorage.removeItem(buildKey(userId));
  } catch {
    // ignore
  }
};
