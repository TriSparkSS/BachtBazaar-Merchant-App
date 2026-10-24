import AsyncStorage from '@react-native-async-storage/async-storage';

const DELIVERY_DISMISSED_KEY = 'merchant_dismissed_delivery_orders_v1';
const USER_REQUEST_DISMISSED_KEY = 'merchant_dismissed_user_requests_v1';

type DismissedStore = {
  ids: string[];
};

const readIds = async (key: string): Promise<string[]> => {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as DismissedStore;
    return Array.isArray(parsed.ids) ? parsed.ids.filter(Boolean) : [];
  } catch {
    return [];
  }
};

const writeIds = async (key: string, ids: string[]) => {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  await AsyncStorage.setItem(key, JSON.stringify({ ids: unique }));
};

export type DismissedRequestIds = {
  delivery: string[];
  userRequest: string[];
};

export const loadDismissedRequestIds = async (): Promise<DismissedRequestIds> => {
  const [delivery, userRequest] = await Promise.all([
    readIds(DELIVERY_DISMISSED_KEY),
    readIds(USER_REQUEST_DISMISSED_KEY),
  ]);
  return { delivery, userRequest };
};

export const dismissDeliveryOrderId = async (orderId: string) => {
  const ids = await readIds(DELIVERY_DISMISSED_KEY);
  if (!ids.includes(orderId)) {
    await writeIds(DELIVERY_DISMISSED_KEY, [...ids, orderId]);
  }
};

export const dismissUserRequestId = async (requestId: string) => {
  const ids = await readIds(USER_REQUEST_DISMISSED_KEY);
  if (!ids.includes(requestId)) {
    await writeIds(USER_REQUEST_DISMISSED_KEY, [...ids, requestId]);
  }
};

export const isDeliveryOrderDismissed = (orderId: string, dismissed: DismissedRequestIds) =>
  dismissed.delivery.includes(orderId);

export const isUserRequestDismissed = (requestId: string, dismissed: DismissedRequestIds) =>
  dismissed.userRequest.includes(requestId);
