import AsyncStorage from '@react-native-async-storage/async-storage';
import { MerchantGoal } from '../services/goalApi';
import { QuestDashboardItem } from '../services/questApi';

const STORAGE_KEY = 'merchant_progress_order_v1';
const LEGACY_GOAL_KEY = 'merchant_goal_order_v1';

export const toQuestOrderKey = (questId: string) => `quest:${questId}`;
export const toGoalOrderKey = (goalId: string) => `goal:${goalId}`;

export const buildDefaultProgressOrder = (questIds: string[], goalIds: string[]) => [
  ...questIds.map(toQuestOrderKey),
  ...goalIds.map(toGoalOrderKey),
];

export const mergeProgressOrder = (defaultOrder: string[], savedOrder: string[]) => {
  const validSaved = savedOrder.filter((key) => defaultOrder.includes(key));
  const missing = defaultOrder.filter((key) => !validSaved.includes(key));
  return [...validSaved, ...missing];
};

export const loadProgressOrder = async (): Promise<string[]> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((key) => typeof key === 'string');
      }
    }

    const legacyRaw = await AsyncStorage.getItem(LEGACY_GOAL_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed)) {
        return parsed.filter((id) => typeof id === 'string').map(toGoalOrderKey);
      }
    }

    return [];
  } catch {
    return [];
  }
};

export const saveProgressOrder = async (order: string[]) => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(order));
  } catch (error) {
    console.log('Failed to save progress order', error);
  }
};

export const applyProgressOrder = <T extends { orderKey: string }>(
  items: T[],
  savedOrder: string[] | null | undefined,
) => {
  if (!items.length) return items;

  const defaultOrder = items.map((item) => item.orderKey);
  const order = savedOrder?.length ? mergeProgressOrder(defaultOrder, savedOrder) : defaultOrder;
  const itemMap = new Map(items.map((item) => [item.orderKey, item]));
  const ordered = order.filter((key) => itemMap.has(key)).map((key) => itemMap.get(key)!);
  const remaining = items.filter((item) => !order.includes(item.orderKey));
  return [...ordered, ...remaining];
};

// Backward-compatible helpers used elsewhere
export const applyGoalOrder = (goals: MerchantGoal[], savedOrder: string[] | null | undefined) => {
  if (!savedOrder?.length) return goals;
  const goalIds = savedOrder
    .filter((key) => key.startsWith('goal:'))
    .map((key) => key.replace(/^goal:/, ''));
  const legacyIds = savedOrder.filter((key) => !key.includes(':'));
  const order = goalIds.length ? goalIds : legacyIds;
  const goalMap = new Map(goals.map((goal) => [goal._id, goal]));
  const ordered = order.filter((id) => goalMap.has(id)).map((id) => goalMap.get(id)!);
  const remaining = goals.filter((goal) => !order.includes(goal._id));
  return [...ordered, ...remaining];
};

export const loadGoalOrder = loadProgressOrder;
export const saveGoalOrder = async (goalIds: string[]) => {
  const order = goalIds.map(toGoalOrderKey);
  await saveProgressOrder(order);
};

export const mergeGoalOrder = (goals: MerchantGoal[], savedOrder: string[]) => {
  const defaultOrder = goals.map((goal) => toGoalOrderKey(goal._id));
  const normalizedSaved = savedOrder.map((entry) =>
    entry.includes(':') ? entry : toGoalOrderKey(entry),
  );
  return mergeProgressOrder(defaultOrder, normalizedSaved).map((key) => key.replace(/^goal:/, ''));
};
