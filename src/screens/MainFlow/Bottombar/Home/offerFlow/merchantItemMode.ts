import { Category } from '../../../../../services/merchantApi';

export type MerchantItemMode = 'product' | 'service' | 'unknown';

type ShopDraftLike = {
  categoryType?: string;
  subCategoryType?: string;
  categoryId?: string;
};

export const normalizeItemMode = (raw?: string): MerchantItemMode => {
  const token = String(raw || '').trim().toLowerCase();
  if (token === 'product' || token === 'products') return 'product';
  if (token === 'service' || token === 'services') return 'service';
  return 'unknown';
};

/** Swaps "product(s)" for "service(s)" in UI copy when the shop sells services. Display text only. */
export const toCatalogWording = (text: string, mode: MerchantItemMode): string =>
  mode === 'service'
    ? text
        .replace(/PRODUCT/g, 'SERVICE')
        .replace(/Product/g, 'Service')
        .replace(/product/g, 'service')
    : text;

export const resolveMerchantItemModeFromDraft = (shopDraft: ShopDraftLike): MerchantItemMode => {
  const fromCategory = normalizeItemMode(shopDraft.categoryType);
  if (fromCategory !== 'unknown') return fromCategory;
  return normalizeItemMode(shopDraft.subCategoryType);
};

export const resolveMerchantItemModeWithCategories = (
  shopDraft: ShopDraftLike,
  categories: Category[],
): MerchantItemMode => {
  const fromDraft = resolveMerchantItemModeFromDraft(shopDraft);
  if (fromDraft !== 'unknown') return fromDraft;
  if (!shopDraft.categoryId) return 'unknown';
  const match = categories.find((cat) => cat._id === shopDraft.categoryId);
  return normalizeItemMode(match?.type);
};

export const resolveCatalogKind = (
  shopDraft: ShopDraftLike,
  categories: Category[] = [],
): 'product' | 'service' => {
  const mode = categories.length
    ? resolveMerchantItemModeWithCategories(shopDraft, categories)
    : resolveMerchantItemModeFromDraft(shopDraft);
  return mode === 'service' ? 'service' : 'product';
};

const firstImageValue = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = firstImageValue(entry);
      if (found) return found;
    }
    return '';
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return firstImageValue(record.url || record.uri || record.path || record.src || record.thumbnail || record.image);
  }
  return '';
};

export const getItemThumbnailUri = (
  item: { thumbnail?: unknown; image?: unknown; images?: unknown },
  resolveAssetUrl: (url?: string) => string,
) => {
  const raw = firstImageValue(item?.thumbnail) || firstImageValue(item?.image) || firstImageValue(item?.images);
  return raw ? resolveAssetUrl(raw) : '';
};

export const resolveCatalogId = (value: any): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return resolveCatalogId(value[0]);
  if (typeof value?._id === 'string') return value._id;
  if (typeof value?.id === 'string') return value.id;
  if (typeof value?.value === 'string') return value.value;
  return '';
};

export const resolveCatalogIds = (value: any): string[] => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.flatMap((entry) => resolveCatalogIds(entry)).filter(Boolean);
  }
  const single = resolveCatalogId(value);
  return single ? [single] : [];
};

export const matchesCatalogFilter = (value: any, filterId?: string) => {
  if (!filterId) return true;
  return resolveCatalogIds(value).includes(filterId);
};

export const filterCatalogByCategory = <T extends { category_id?: any; subcategory_id?: any }>(
  items: T[],
  categoryId?: string,
  subcategoryId?: string,
): T[] => {
  if (!categoryId && !subcategoryId) return items;
  return items.filter((item) => {
    if (categoryId && resolveCatalogIds(item.category_id).length && !matchesCatalogFilter(item.category_id, categoryId)) {
      return false;
    }
    if (subcategoryId && resolveCatalogIds(item.subcategory_id).length && !matchesCatalogFilter(item.subcategory_id, subcategoryId)) {
      return false;
    }
    return true;
  });
};
