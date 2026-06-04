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

export const getItemThumbnailUri = (
  item: { thumbnail?: string; image?: string; images?: string[] },
  resolveAssetUrl: (url?: string) => string,
) => {
  const raw = item?.thumbnail || item?.image || item?.images?.[0] || '';
  return resolveAssetUrl(raw);
};
