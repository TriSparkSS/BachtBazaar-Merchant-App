const hasText = (value: unknown): boolean => String(value ?? '').trim().length > 0;

const resolveId = (value: unknown): string => {
  if (!value) {
    return '';
  }
  if (typeof value === 'string') {
    return value.trim();
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return String(record._id || record.id || record.name || '').trim();
  }
  return String(value).trim();
};

/** Personal details saved on the merchant record (documents are ignored). */
export const isPersonalProfileCompleteInDb = (
  merchant?: {
    name?: string | null;
    gender?: string | null;
    city?: string | null;
    phone?: string | null;
  } | null,
): boolean =>
  Boolean(
    merchant &&
      hasText(merchant.name) &&
      hasText(merchant.gender) &&
      hasText(merchant.city) &&
      hasText(merchant.phone),
  );

/** Store details saved on the shop record from GET /profile/merchant (documents are ignored). */
export const isStoreProfileCompleteInDb = (shop?: Record<string, any> | null): boolean => {
  if (!shop || typeof shop !== 'object') {
    return false;
  }
  const shopName = shop.shopName || shop.name;
  const category = shop.categoryId || shop.category_id || shop.category;
  const address = shop.address || shop.address1;
  const city = shop.city;
  const phone = shop.phone;
  return Boolean(
    hasText(shopName) &&
      resolveId(category) &&
      hasText(address) &&
      hasText(city) &&
      hasText(phone),
  );
};

/** 50% personal + 50% store from database. Documents never count. */
export const getProfileStoreProgressPercent = (
  merchant?: {
    name?: string | null;
    gender?: string | null;
    city?: string | null;
    phone?: string | null;
  } | null,
  shop?: Record<string, any> | null,
): number => {
  const personalDone = isPersonalProfileCompleteInDb(merchant);
  const storeDone = isStoreProfileCompleteInDb(shop);
  return Math.round(((Number(personalDone) + Number(storeDone)) / 2) * 100);
};

export const getMissingProfileStoreLabels = (
  merchant?: {
    name?: string | null;
    gender?: string | null;
    city?: string | null;
    phone?: string | null;
  } | null,
  shop?: Record<string, any> | null,
): string[] => {
  const missing: string[] = [];
  if (!isPersonalProfileCompleteInDb(merchant)) {
    missing.push('Personal details');
  }
  if (!isStoreProfileCompleteInDb(shop)) {
    missing.push('Store details');
  }
  return missing;
};
