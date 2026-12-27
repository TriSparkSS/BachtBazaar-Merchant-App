const text = (value: unknown): string => String(value ?? '').trim();

const resolveId = (value: unknown): string => {
  if (!value) {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return text(record._id || record.id);
  }
  return '';
};

export const resolveSavedShopName = (...sources: Array<Record<string, any> | null | undefined>): string => {
  for (const source of sources) {
    const name = text(
      source?.shopName || source?.name || source?.storeName || source?.businessName,
    );
    if (name) {
      return name;
    }
  }
  return '';
};

export const resolveSavedCategoryId = (...sources: Array<Record<string, any> | null | undefined>): string => {
  for (const source of sources) {
    const id = resolveId(source?.categoryId || source?.category_id || source?.category);
    if (id) {
      return id;
    }
  }
  return '';
};

export const mergeShopDraftWithProfile = (
  shopDraft: Record<string, any> | null | undefined,
  snapshotShop: Record<string, any> | null | undefined,
) => {
  const shopName = resolveSavedShopName(shopDraft, snapshotShop);
  const categoryId = resolveSavedCategoryId(shopDraft, snapshotShop);
  const address = text(shopDraft?.address || snapshotShop?.address || shopDraft?.address1 || snapshotShop?.address1);
  const address1 = text(shopDraft?.address1 || snapshotShop?.address1 || address);
  const city = text(shopDraft?.city || snapshotShop?.city);
  const phone = text(shopDraft?.phone || snapshotShop?.phone);
  const area = text(shopDraft?.area || snapshotShop?.area);
  const latitude = shopDraft?.latitude ?? snapshotShop?.latitude;
  const longitude = shopDraft?.longitude ?? snapshotShop?.longitude;

  return {
    ...snapshotShop,
    ...shopDraft,
    shopName,
    categoryId,
    address,
    address1,
    city,
    phone,
    area,
    latitude,
    longitude,
  };
};
