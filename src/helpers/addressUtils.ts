const ADDRESS_PART_KEYS = [
  'fullAddress',
  'formattedAddress',
  'address',
  'line1',
  'line2',
  'street',
  'area',
  'locality',
  'landmark',
  'city',
  'state',
  'pincode',
  'postalCode',
  'zip',
  'country',
] as const;

export const formatAddressValue = (value: unknown): string => {
  if (value == null) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (typeof value !== 'object') return String(value);

  const obj = value as Record<string, unknown>;
  const parts = ADDRESS_PART_KEYS.map((key) => obj[key])
    .filter((part) => part != null && String(part).trim())
    .map((part) => String(part).trim());

  if (parts.length) return [...new Set(parts)].join(', ');

  return Object.values(obj)
    .filter((part) => part != null && typeof part !== 'object')
    .map((part) => String(part).trim())
    .filter(Boolean)
    .join(', ');
};

export type ShopAddressDraftLike = {
  address?: string;
  address1?: string;
  area?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
};

/** Label for address summary (area search field or legacy address lines). */
export const resolveShopAreaLabel = (shop: ShopAddressDraftLike | null | undefined): string =>
  (shop?.area || shop?.address || shop?.address1 || shop?.city || '').trim();

/** True when the shop has a saved street address plus city or map coordinates (area optional). */
export const isShopBusinessAddressComplete = (shop: ShopAddressDraftLike | null | undefined): boolean => {
  const address = (shop?.address || shop?.address1 || '').trim();
  if (!address) {
    return false;
  }
  const city = shop?.city?.trim();
  const area = shop?.area?.trim();
  const hasCoords =
    typeof shop?.latitude === 'number' &&
    typeof shop?.longitude === 'number' &&
    !Number.isNaN(shop.latitude) &&
    !Number.isNaN(shop.longitude);
  return Boolean(area || city || hasCoords);
};

export const formatDisplayText = (value: unknown, fallback = ''): string => {
  if (value == null) return fallback;
  if (typeof value === 'string') return value.trim() || fallback;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (typeof value === 'object') {
    const formatted = formatAddressValue(value);
    return formatted || fallback;
  }
  return fallback;
};
