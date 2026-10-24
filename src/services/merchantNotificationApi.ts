import { apiRequest } from './apiClient';

const MERCHANTS_API_BASE = 'https://bachatbazaar.tech/api/merchants';
const MERCHANT_NOTIFY_API = 'https://bachatbazaar.tech/api/merchant/notify';

export const saveMerchantFcmTokenRequest = (token: string, fcmToken: string) =>
  apiRequest<{ success: boolean; message?: string }>(`${MERCHANTS_API_BASE}/fcm-token`, {
    method: 'PATCH',
    token,
    isUrlEncoded: true,
    body: `fcmToken=${encodeURIComponent(fcmToken)}`,
  });

export type MerchantNotification = {
  _id: string;
  title: string;
  message: string;
  type?: string;
  isRead?: boolean;
  createdAt?: string;
  metadata?: Record<string, unknown>;
};

const normalizeNotification = (entry: Record<string, any>): MerchantNotification => ({
  _id: String(entry._id || entry.id || `${Date.now()}`),
  title: String(entry.title || entry.subject || entry.message || 'Notification'),
  message: String(entry.message || entry.body || entry.description || entry.title || ''),
  type: entry.type ? String(entry.type) : undefined,
  isRead: Boolean(entry.isRead ?? entry.read ?? false),
  createdAt: entry.createdAt || entry.created_at || entry.timestamp,
  metadata: entry.metadata && typeof entry.metadata === 'object' ? entry.metadata : undefined,
});

export const fetchMerchantNotificationsRequest = (token: string) =>
  apiRequest<{ success: boolean; count?: number; data?: MerchantNotification[]; message?: string }>(
    MERCHANT_NOTIFY_API,
    { method: 'GET', token },
  ).then((response) => {
    const raw = response as Record<string, any>;
    const list = Array.isArray(raw.data)
      ? raw.data
      : Array.isArray(raw.notifications)
        ? raw.notifications
        : [];

    return {
      ...response,
      data: list.map((entry) => normalizeNotification(entry as Record<string, any>)),
    };
  });
