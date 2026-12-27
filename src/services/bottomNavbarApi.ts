import { apiRequest } from './apiClient';
import { MERCHANT_API_BASE } from '../config/env';

export type BottomNavbarFeature = 'delivery' | 'bestPriceRequest' | 'merchantBid';

export type BottomNavbarSlot = {
  entityId: string | null;
  isClosed: boolean;
  updatedAt?: string;
};

export type BottomNavbarState = {
  delivery: BottomNavbarSlot;
  bestPriceRequest: BottomNavbarSlot;
  merchantBid: BottomNavbarSlot;
};

const emptySlot = (): BottomNavbarSlot => ({
  entityId: null,
  isClosed: false,
});

const normalizeSlot = (value: unknown): BottomNavbarSlot => {
  if (!value || typeof value !== 'object') return emptySlot();
  const record = value as Record<string, unknown>;
  const rawId = record.entityId;
  const entityId = rawId == null || rawId === '' ? null : String(rawId);
  return {
    entityId,
    isClosed: record.isClosed === true,
    updatedAt: record.updatedAt ? String(record.updatedAt) : undefined,
  };
};

export const normalizeBottomNavbar = (data: unknown): BottomNavbarState => {
  const record = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  return {
    delivery: normalizeSlot(record.delivery),
    bestPriceRequest: normalizeSlot(record.bestPriceRequest),
    merchantBid: normalizeSlot(record.merchantBid),
  };
};

const formBody = (entityId: string, feature: BottomNavbarFeature) => {
  const body = new URLSearchParams();
  body.append('entityId', entityId);
  body.append('feature', feature);
  return body.toString();
};

export const fetchBottomNavbarRequest = (token: string) =>
  apiRequest<{ success?: boolean; data?: unknown }>(`${MERCHANT_API_BASE}/bottom-navbar`, {
    method: 'GET',
    token,
  }).then((response) => normalizeBottomNavbar(response.data));

export const upsertBottomNavbarRequest = (token: string, entityId: string, feature: BottomNavbarFeature) =>
  apiRequest<{ success?: boolean; data?: unknown }>(`${MERCHANT_API_BASE}/bottom-navbar`, {
    method: 'POST',
    token,
    isUrlEncoded: true,
    body: formBody(entityId, feature),
  }).then((response) => normalizeBottomNavbar(response.data));

export const closeBottomNavbarRequest = (token: string, entityId: string, feature: BottomNavbarFeature) =>
  apiRequest<{ success?: boolean; data?: unknown }>(`${MERCHANT_API_BASE}/bottom-navbar/close`, {
    method: 'PATCH',
    token,
    isUrlEncoded: true,
    body: formBody(entityId, feature),
  }).then((response) => normalizeBottomNavbar(response.data));
