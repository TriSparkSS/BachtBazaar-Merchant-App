import { formatApiTime } from '../helpers/deliveryTimeUtils';
import { apiRequest } from './apiClient';

const MERCHANTS_API_BASE = 'https://bachatbazaar.tech/api/merchants';
const DELIVERY_API_BASE = 'https://bachatbazaar.tech/api/delivery/merchant';

export type MerchantDeliveryStatus = {
  merchantId?: string;
  merchantName?: string;
  isDeliveryEnabled: boolean;
};

export type DeliveryTimeRateConfig = {
  isEnabled: boolean;
  ratePerKm: number;
  flatSurcharge?: number;
  startTime: string;
  endTime: string;
};

export type DeliveryPricing = {
  baseFee: number;
  ratePerKm: number;
  minimumDeliveryFee: number;
  nightConfig: DeliveryTimeRateConfig;
  peakConfig?: DeliveryTimeRateConfig;
};

export type MerchantDeliveryPricingPayload = {
  baseFee: number;
  ratePerKm: number;
  minimumDeliveryFee: number;
  nightConfig: DeliveryTimeRateConfig;
  peakConfig?: DeliveryTimeRateConfig;
};

export type MerchantDeliveryPricingData = {
  merchantId?: string;
  isDeliveryEnabled: boolean;
  deliveryPricing: DeliveryPricing;
};

const defaultTimeRateConfig = (): DeliveryTimeRateConfig => ({
  isEnabled: false,
  ratePerKm: 0,
  flatSurcharge: 0,
  startTime: '20:00',
  endTime: '08:00',
});

const sanitizeTimeRateConfigForApi = (config: DeliveryTimeRateConfig): DeliveryTimeRateConfig => ({
  isEnabled: Boolean(config.isEnabled),
  ratePerKm: Number(config.ratePerKm ?? 0),
  flatSurcharge: Number(config.flatSurcharge ?? 0),
  startTime: formatApiTime(config.startTime, '20:00'),
  endTime: formatApiTime(config.endTime, '08:00'),
});

const normalizeTimeRateConfig = (value: Record<string, unknown> | undefined): DeliveryTimeRateConfig => ({
  isEnabled: Boolean(value?.isEnabled),
  ratePerKm: Number(value?.ratePerKm ?? 0),
  flatSurcharge: Number(value?.flatSurcharge ?? 0),
  startTime: formatApiTime(String(value?.startTime ?? ''), '20:00'),
  endTime: formatApiTime(String(value?.endTime ?? ''), '08:00'),
});

const normalizeDeliveryPricing = (value: Record<string, unknown> | undefined): DeliveryPricing => ({
  baseFee: Number(value?.baseFee ?? 0),
  ratePerKm: Number(value?.ratePerKm ?? 0),
  minimumDeliveryFee: Number(value?.minimumDeliveryFee ?? 0),
  nightConfig: normalizeTimeRateConfig(value?.nightConfig as Record<string, unknown> | undefined),
  peakConfig: value?.peakConfig
    ? normalizeTimeRateConfig(value.peakConfig as Record<string, unknown>)
    : defaultTimeRateConfig(),
});

const normalizeDeliveryPricingResponse = (data: Record<string, unknown> | undefined): MerchantDeliveryPricingData | undefined => {
  if (!data) return undefined;
  return {
    merchantId: data.merchantId != null ? String(data.merchantId) : undefined,
    isDeliveryEnabled: Boolean(data.isDeliveryEnabled),
    deliveryPricing: normalizeDeliveryPricing(data.deliveryPricing as Record<string, unknown> | undefined),
  };
};

export type DeliveryOrderItem = {
  name?: string;
  productName?: string;
  quantity?: number;
  description?: string;
  price?: number;
  address?: string | Record<string, unknown>;
};

export type DeliveryAddress = string | Record<string, unknown>;

export type DeliveryOrder = {
  _id: string;
  orderId?: string;
  orderNumber?: string;
  status?: string;
  customerName?: string;
  customerPhone?: string;
  contactPhone?: string;
  customer?: {
    name?: string;
    phone?: string;
  };
  user?: {
    _id?: string;
    name?: string;
    phone?: string;
  };
  userId?: {
    _id?: string;
    name?: string;
    phone?: string;
  };
  items?: DeliveryOrderItem[];
  productName?: string;
  productDescription?: string;
  deliveryAddress?: DeliveryAddress;
  address?: DeliveryAddress;
  distanceKm?: number;
  distance?: number;
  itemPrice?: number;
  deliveryFee?: number;
  platformFee?: number;
  totalAmount?: number;
  deliveryEarnings?: number;
  earnings?: number;
  note?: string;
  paymentStatus?: string;
  estimatedDeliveryMinutes?: number;
  estimatedDeliveryTime?: {
    value?: number;
    unit?: string;
  };
  declineReason?: string;
  cancelReason?: string | null;
  merchantId?: string;
  expectedDeliveryAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

const normalizeDeliveryOrder = (entry: Record<string, any>): DeliveryOrder => {
  const user = entry.userId || entry.user || entry.customer;
  const estimatedDeliveryTime = entry.estimatedDeliveryTime || entry.estimated_delivery_time;

  return {
    _id: String(entry._id || entry.orderId || ''),
    orderId: entry.orderId || entry.orderNumber || entry._id,
    orderNumber: entry.orderNumber || entry.orderId,
    status: String(entry.status || 'pending').toLowerCase(),
    customerName: entry.customerName || user?.name,
    customerPhone: entry.customerPhone || entry.contactPhone || user?.phone,
    contactPhone: entry.contactPhone || user?.phone,
    customer: entry.customer || (user ? { name: user.name, phone: user.phone } : undefined),
    user: user ? { _id: user._id, name: user.name, phone: user.phone } : undefined,
    userId: entry.userId,
    items: Array.isArray(entry.items) ? entry.items : undefined,
    productName: entry.productName || entry.items?.[0]?.name || entry.items?.[0]?.productName,
    productDescription: entry.productDescription || entry.items?.[0]?.description,
    deliveryAddress: entry.deliveryAddress || entry.address || entry.customerAddress || entry.items?.[0]?.address,
    address: entry.address,
    distanceKm: Number(entry.distanceKm ?? entry.distance ?? 0) || undefined,
    distance: entry.distance,
    itemPrice: Number(entry.itemPrice ?? entry.items?.[0]?.price ?? 0) || undefined,
    deliveryFee: Number(entry.deliveryFee ?? entry.deliveryEarnings ?? entry.earnings ?? 0) || undefined,
    platformFee: Number(entry.platformFee ?? 0) || undefined,
    totalAmount: Number(entry.totalAmount ?? 0) || undefined,
    deliveryEarnings: Number(entry.deliveryEarnings ?? entry.deliveryFee ?? entry.earnings ?? 0) || undefined,
    earnings: entry.earnings,
    note: entry.note,
    paymentStatus: entry.paymentStatus,
    estimatedDeliveryMinutes:
      entry.estimatedDeliveryMinutes ??
      entry.estimatedMinutes ??
      estimatedDeliveryTime?.value ??
      entry.deliveryTimeMinutes,
    estimatedDeliveryTime: estimatedDeliveryTime
      ? { value: Number(estimatedDeliveryTime.value), unit: estimatedDeliveryTime.unit || 'minutes' }
      : undefined,
    declineReason: entry.declineReason,
    cancelReason: entry.cancelReason,
    merchantId: entry.merchantId,
    expectedDeliveryAt: entry.expectedDeliveryAt,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
};

const extractDeliveryOrders = (response: Record<string, any>) => {
  if (Array.isArray(response.data)) return response.data;
  if (Array.isArray(response.data?.data)) return response.data.data;
  if (Array.isArray(response.orders)) return response.orders;
  return [];
};

export const fetchMerchantDeliveryStatusRequest = (token: string, merchantId: string) =>
  apiRequest<{ success: boolean; data?: MerchantDeliveryStatus; message?: string }>(
    `${MERCHANTS_API_BASE}/${merchantId}/delivery-status`,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    data: response.data
      ? {
          merchantId: response.data.merchantId,
          merchantName: response.data.merchantName,
          isDeliveryEnabled: Boolean(response.data.isDeliveryEnabled),
        }
      : undefined,
  }));

export const updateMerchantDeliveryStatusRequest = (token: string, isDeliveryEnabled: boolean) =>
  apiRequest<{ success: boolean; message?: string; data?: MerchantDeliveryStatus }>(
    `${MERCHANTS_API_BASE}/delivery-status`,
    {
      method: 'PATCH',
      token,
      body: { isDeliveryEnabled },
    },
  );

export const fetchDeliveryPricingRequest = (token: string) =>
  apiRequest<{ success: boolean; message?: string; data?: MerchantDeliveryPricingData }>(
    `${MERCHANTS_API_BASE}/delivery-pricing`,
    { method: 'GET', token },
  ).then((response) => ({
    ...response,
    data: normalizeDeliveryPricingResponse(response.data as Record<string, unknown> | undefined),
  }));

export const updateDeliveryPricingRequest = (
  token: string,
  payload: MerchantDeliveryPricingPayload,
) => {
  const body: MerchantDeliveryPricingPayload = {
    baseFee: Number(payload.baseFee ?? 0),
    ratePerKm: Number(payload.ratePerKm ?? 0),
    minimumDeliveryFee: Number(payload.minimumDeliveryFee ?? 0),
    nightConfig: sanitizeTimeRateConfigForApi(payload.nightConfig),
    ...(payload.peakConfig
      ? { peakConfig: sanitizeTimeRateConfigForApi(payload.peakConfig) }
      : {}),
  };

  return apiRequest<{ success: boolean; message?: string; data?: MerchantDeliveryPricingData }>(
    `${MERCHANTS_API_BASE}/delivery-pricing`,
    {
      method: 'PATCH',
      token,
      body,
    },
  ).then((response) => ({
    ...response,
    data: normalizeDeliveryPricingResponse(response.data as Record<string, unknown> | undefined),
  }));
};

export const fetchDeliveryOrdersRequest = (token: string) =>
  apiRequest<{ success: boolean; data?: DeliveryOrder[] | { data?: DeliveryOrder[] }; orders?: DeliveryOrder[] }>(
    `${DELIVERY_API_BASE}/delivery-orders`,
    { method: 'GET', token },
  ).then((response) => {
    const raw = extractDeliveryOrders(response as Record<string, any>);
    return {
      ...response,
      data: raw.map((entry) => normalizeDeliveryOrder(entry as Record<string, any>)),
    };
  });

export const respondDeliveryOrderRequest = (
  token: string,
  orderId: string,
  params: {
    action: 'accept' | 'decline';
    declineReason?: string;
    estimatedMinutes?: number;
    estimatedDeliveryMinutes?: number;
    merchantDeliversSelf?: boolean;
    giftProductId?: string;
    timeUnit?: string;
  },
) => {
  const minutes = params.estimatedMinutes ?? params.estimatedDeliveryMinutes;
  const body: Record<string, unknown> = {
    action: params.action,
  };
  if (params.declineReason) body.declineReason = params.declineReason;
  if (minutes != null) {
    body.estimatedMinutes = minutes;
    body.timeUnit = params.timeUnit || 'minutes';
  }
  if (typeof params.merchantDeliversSelf === 'boolean') {
    body.merchantDeliversSelf = params.merchantDeliversSelf;
  }
  if (params.giftProductId?.trim()) {
    body.gift_product_id = params.giftProductId.trim();
  }

  return apiRequest<{ success: boolean; message?: string; data?: DeliveryOrder }>(
    `${DELIVERY_API_BASE}/delivery-orders/${orderId}/respond`,
    {
      method: 'PATCH',
      token,
      body,
    },
  ).then((response) => ({
    ...response,
    data: response.data ? normalizeDeliveryOrder(response.data as Record<string, any>) : undefined,
  }));
};

export const updateDeliveryOrderStatusRequest = (
  token: string,
  orderId: string,
  params: {
    status: string;
    paymentStatus?: string;
  },
) => {
  const body = new URLSearchParams();
  body.append('status', params.status);
  if (params.paymentStatus) body.append('paymentStatus', params.paymentStatus);

  return apiRequest<{ success: boolean; message?: string; data?: DeliveryOrder }>(
    `${DELIVERY_API_BASE}/delivery-orders/${orderId}/status`,
    {
      method: 'PATCH',
      token,
      isUrlEncoded: true,
      body: body.toString(),
    },
  ).then((response) => ({
    ...response,
    data: response.data ? normalizeDeliveryOrder(response.data as Record<string, any>) : undefined,
  }));
};
