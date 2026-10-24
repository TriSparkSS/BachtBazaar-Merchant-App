import { MerchantOffer } from '../services/merchantApi';

export const OFFER_QR_TYPE = 'bachatbazaar_offer';
export const USER_QR_TYPE = 'bachatbazaar_user';
export const REDEMPTION_QR_TYPE = 'bachatbazaar_redemption';

/** Merchant display QR — customer scans to view offer details */
export type OfferQrPayload = {
  type: typeof OFFER_QR_TYPE;
  version: 1;
  offerId: string;
  shopId?: string;
  title: string;
  description?: string;
  discountPercentage?: number;
  minimumPurchaseAmount?: number;
  startDate?: string;
  endDate?: string;
  offerType?: string;
  isActive?: boolean;
};

/** Customer redemption QR — merchant scans to verify & redeem */
export type RedemptionQrPayload = {
  type: typeof REDEMPTION_QR_TYPE;
  version: 1;
  userId: string;
  offerId?: string;
  shopId?: string;
  title: string;
  customerName?: string;
  discountPercentage?: number;
  minimumPurchaseAmount?: number;
  validTill?: string;
};

/** Normalized data used by the merchant scan screen */
export type ParsedQrData = {
  raw: string;
  userId?: string;
  offerId?: string;
  shopId?: string;
  title: string;
  customerName?: string;
  discountPercentage?: number;
  minimumPurchaseAmount?: number;
  validTill?: string;
  canRedeem: boolean;
};

const resolveOfferTypeLabel = (offerType: MerchantOffer['offer_type_id']) => {
  if (!offerType) return '';
  if (typeof offerType === 'string') return offerType;
  return offerType.label || offerType.value || offerType._id || '';
};

const resolveId = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'object') {
    const record = value as { _id?: string; id?: string };
    return String(record._id || record.id || '').trim();
  }
  return '';
};

export const resolveOfferShopId = (offer?: MerchantOffer | null, fallbackShopId?: string) =>
  resolveId(offer?.shop_id) ||
  resolveId(offer?.shopId) ||
  resolveId(offer?.shop) ||
  String(fallbackShopId || '').trim();

export const buildOfferQrPayload = (offer: MerchantOffer, shopId?: string): OfferQrPayload => ({
  type: OFFER_QR_TYPE,
  version: 1,
  offerId: offer._id,
  shopId: resolveOfferShopId(offer, shopId) || undefined,
  title: offer.title || 'Untitled Offer',
  description: offer.description,
  discountPercentage: offer.discount_percentage,
  minimumPurchaseAmount: offer.minimum_purchase_amount,
  startDate: offer.start_date,
  endDate: offer.end_date,
  offerType: resolveOfferTypeLabel(offer.offer_type_id),
  isActive: offer.is_active,
});

export const buildRedemptionQrPayload = (input: Omit<RedemptionQrPayload, 'type' | 'version'>): RedemptionQrPayload => ({
  type: REDEMPTION_QR_TYPE,
  version: 1,
  userId: input.userId,
  offerId: input.offerId,
  shopId: input.shopId,
  title: input.title,
  customerName: input.customerName,
  discountPercentage: input.discountPercentage,
  minimumPurchaseAmount: input.minimumPurchaseAmount,
  validTill: input.validTill,
});

export const encodeOfferQrValue = (offer: MerchantOffer, shopId?: string) =>
  JSON.stringify(buildOfferQrPayload(offer, shopId));

/**
 * Compact offer QR for posters & templates — fewer modules, larger dots, easier to scan.
 * Parser accepts both compact and full payloads.
 */
export const encodeOfferQrDisplayValue = (offer: MerchantOffer, shopId?: string) => {
  const resolvedShopId = resolveOfferShopId(offer, shopId);
  return JSON.stringify({
    type: OFFER_QR_TYPE,
    v: 1,
    id: offer._id,
    offerId: offer._id,
    shopId: resolvedShopId || undefined,
  });
};

export const encodeRedemptionQrValue = (input: Omit<RedemptionQrPayload, 'type' | 'version'>) =>
  JSON.stringify(buildRedemptionQrPayload(input));

const pickString = (...values: unknown[]) => {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
  }
  return undefined;
};

const pickNumber = (...values: unknown[]) => {
  for (const value of values) {
    const num = Number(value);
    if (Number.isFinite(num)) {
      return num;
    }
  }
  return undefined;
};

const pickUserId = (payload: Record<string, any>) => {
  const data = payload.data && typeof payload.data === 'object' ? (payload.data as Record<string, any>) : null;
  const user = payload.user && typeof payload.user === 'object' ? (payload.user as Record<string, any>) : null;

  return pickString(
    payload.userId,
    payload.user_id,
    payload.customerId,
    payload.customer_id,
    user?.userId,
    user?.user_id,
    user?.id,
    user?._id,
    data?.userId,
    data?.user_id,
    data?.customerId,
    data?.customer_id,
    typeof payload.user === 'string' ? payload.user : undefined,
  );
};

const pickOfferId = (payload: Record<string, any>, nestedOffer: Record<string, any>) => {
  const data = payload.data && typeof payload.data === 'object' ? (payload.data as Record<string, any>) : null;
  const claim = payload.claim && typeof payload.claim === 'object' ? (payload.claim as Record<string, any>) : null;

  return pickString(
    nestedOffer.offerId,
    nestedOffer.offer_id,
    nestedOffer._id,
    nestedOffer.id,
    payload.offerId,
    payload.offer_id,
    payload.id,
    typeof payload.offer === 'string' ? payload.offer : undefined,
    data?.offerId,
    data?.offer_id,
    claim?.offerId,
    claim?.offer_id,
    claim?.offer?._id,
    claim?.offer?.id,
  );
};

const tryParseJsonPayload = (raw: string): Record<string, any> | null => {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, any>;
    }
  } catch {
    // fall through
  }
  return null;
};

const tryParseUrlPayload = (raw: string): Record<string, any> | null => {
  try {
    const url = new URL(raw);
    const params = Object.fromEntries(url.searchParams.entries());
    if (Object.keys(params).length > 0) {
      return params;
    }
  } catch {
    // fall through
  }
  return null;
};

const normalizeScanData = (payload: Record<string, any>, raw: string): ParsedQrData => {
  const nestedOffer =
    payload.offer && typeof payload.offer === 'object' ? (payload.offer as Record<string, any>) : payload;

  const userId = pickUserId(payload);
  const offerId = pickOfferId(payload, nestedOffer);
  const shopId = pickString(
    payload.shopId,
    payload.shop_id,
    payload.shop?._id,
    payload.shop?.id,
    nestedOffer.shopId,
    nestedOffer.shop_id,
    nestedOffer.shop?._id,
  );
  const title = pickString(nestedOffer.title, nestedOffer.offerTitle, payload.title, payload.offerTitle, 'Offer')!;
  const customerName = pickString(payload.customerName, payload.customer_name, payload.name, payload.userName);
  const discountPercentage = pickNumber(
    nestedOffer.discountPercentage,
    nestedOffer.discount_percentage,
    payload.discountPercentage,
    payload.discount_percentage,
  );
  const minimumPurchaseAmount = pickNumber(
    nestedOffer.minimumPurchaseAmount,
    nestedOffer.minimum_purchase_amount,
    payload.minimumPurchaseAmount,
    payload.minimum_purchase_amount,
  );
  const validTill = pickString(
    nestedOffer.validTill,
    nestedOffer.endDate,
    nestedOffer.end_date,
    payload.validTill,
    payload.endDate,
    payload.end_date,
  );

  return {
    raw,
    userId,
    offerId,
    shopId,
    title,
    customerName,
    discountPercentage,
    minimumPurchaseAmount,
    validTill,
    canRedeem: Boolean(userId && offerId),
  };
};

export const parseQrCodeValue = (raw: string): ParsedQrData => {
  const trimmed = raw.trim();
  if (!trimmed) {
    console.log('[OfferQrScan] Empty QR value');
    return { raw: trimmed, title: 'Invalid QR', canRedeem: false };
  }

  const parsed = tryParseJsonPayload(trimmed) || tryParseUrlPayload(trimmed);

  if (!parsed) {
    console.log('[OfferQrScan] Unrecognized QR format:', trimmed);
    return { raw: trimmed, title: 'Unrecognized QR', canRedeem: false };
  }

  console.log('[OfferQrScan] Raw QR string:', trimmed);
  console.log('[OfferQrScan] Parsed QR payload:', JSON.stringify(parsed, null, 2));

  const normalized = normalizeScanData(parsed, trimmed);

  console.log('[OfferQrScan] Normalized scan data:', {
    userId: normalized.userId || '(missing)',
    offerId: normalized.offerId || '(missing)',
    title: normalized.title,
    customerName: normalized.customerName,
    discountPercentage: normalized.discountPercentage,
    minimumPurchaseAmount: normalized.minimumPurchaseAmount,
    validTill: normalized.validTill,
    canRedeem: normalized.canRedeem,
  });

  return normalized;
};
