import { Category, Subcategory } from '../services/merchantApi';

export const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

const normalizeLookup = (value?: string) => String(value || '').trim().toLowerCase();

export const resolveCatalogRefId = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return resolveCatalogRefId(value[0]);
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return String(record._id || record.id || record.value || '').trim();
  }
  return '';
};

export const resolveCatalogRefLabel = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (Array.isArray(value)) return resolveCatalogRefLabel(value[0]);
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return String(record.label || record.name || record.value || '').trim();
  }
  return '';
};

export const productMatchesSubcategoryFilter = (
  product: { subcategory_id?: unknown },
  filterId: string,
  filterLabel = '',
) => {
  if (filterId === 'all') return true;
  const productSubcategoryId = resolveCatalogRefId(product.subcategory_id);
  if (productSubcategoryId && productSubcategoryId === filterId) {
    return true;
  }
  const normalizedFilterLabel = normalizeLookup(filterLabel);
  if (!normalizedFilterLabel) return false;
  const productLabel = normalizeLookup(resolveCatalogRefLabel(product.subcategory_id));
  return Boolean(productLabel && productLabel === normalizedFilterLabel);
};

/** Supports catalog items whose subcategory_id may be a string or string[]. */
export const catalogMatchesSubcategoryFilter = (
  item: { subcategory_id?: unknown },
  filterId: string,
  filterLabel = '',
) => {
  if (filterId === 'all') return true;
  const subcategoryRef = item.subcategory_id;
  if (Array.isArray(subcategoryRef)) {
    return subcategoryRef.some((entry) =>
      productMatchesSubcategoryFilter({ subcategory_id: entry }, filterId, filterLabel),
    );
  }
  return productMatchesSubcategoryFilter(item, filterId, filterLabel);
};

export type ShopCategoryDraft = {
  categoryId?: string;
  category?: string;
  subCategoryId?: string;
  subCategory?: string;
  subCategoryIds?: string[];
  subCategories?: string[];
};

export const resolveMerchantCategoryDisplayName = (
  shopDraft: ShopCategoryDraft | null | undefined,
  extraSources: unknown[] = [],
  categories: Array<{ _id?: string; label?: string; name?: string; value?: string }> = [],
): string => {
  const draft = shopDraft || {};
  const rawLabels = [
    resolveCatalogRefLabel(draft.category),
    typeof draft.category === 'string' ? draft.category : '',
    ...extraSources.map((source) => resolveCatalogRefLabel(source) || (typeof source === 'string' ? source : '')),
  ]
    .map((item) => String(item || '').trim())
    .filter(Boolean);

  const genericLabels = new Set(['restaurant', 'your category', 'merchant category', 'category not set']);
  const humanLabel = rawLabels.find(
    (item) => !OBJECT_ID_REGEX.test(item) && !genericLabels.has(normalizeLookup(item)),
  );
  if (humanLabel) {
    return humanLabel;
  }

  const categoryId = String(draft.categoryId || resolveCatalogRefId(draft.category) || '').trim();
  if (categoryId && categories.length) {
    const matched = categories.find((cat) => {
      const id = String(cat._id || '').trim();
      const label = normalizeLookup(cat.label || cat.name || cat.value);
      return id === categoryId || label === normalizeLookup(categoryId);
    });
    const matchedLabel = String(matched?.label || matched?.name || matched?.value || '').trim();
    if (matchedLabel) {
      return matchedLabel;
    }
  }

  return humanLabel || '';
};

export const resolveCategoryIdFromDraft = (
  categoryId: string,
  categories: Category[],
  shopDraft: ShopCategoryDraft,
): string => {
  const candidates = [categoryId, shopDraft.categoryId].filter(Boolean) as string[];
  for (const candidate of candidates) {
    if (OBJECT_ID_REGEX.test(candidate.trim())) {
      return candidate.trim();
    }
  }

  const draftNames = [shopDraft.category].map(normalizeLookup).filter(Boolean);
  for (const draftName of draftNames) {
    const matched = categories.find((cat) => {
      const label = normalizeLookup(cat.label);
      const value = normalizeLookup(cat.value);
      return label === draftName || value === draftName;
    });
    if (matched?._id) {
      return matched._id;
    }
  }

  return '';
};

export const resolveSubcategoryIdFromDraft = (
  subcategoryId: string,
  subcategories: Subcategory[],
  shopDraft: ShopCategoryDraft,
): string => {
  const candidates = [subcategoryId, shopDraft.subCategoryId].filter(Boolean) as string[];
  for (const candidate of candidates) {
    if (OBJECT_ID_REGEX.test(candidate.trim())) {
      return candidate.trim();
    }
  }

  const draftNames = [shopDraft.subCategory, ...(shopDraft.subCategories || [])]
    .map(normalizeLookup)
    .filter(Boolean);

  for (const draftName of draftNames) {
    const matched = subcategories.find((sub) => {
      const label = normalizeLookup(sub.label || sub.name || sub.value);
      return label === draftName;
    });
    if (matched?._id) {
      return matched._id;
    }
  }

  return '';
};

export const catalogMatchesMerchantCategory = (
  item: { category_id?: unknown },
  shopDraft: ShopCategoryDraft,
) => {
  const merchantId = String(shopDraft.categoryId || '').trim();
  const merchantLabel = normalizeLookup(resolveCatalogRefLabel(shopDraft.category) || shopDraft.category);
  const ignoreGenericLabel = !merchantLabel || merchantLabel === 'restaurant' || merchantLabel === 'your category';
  const refs = Array.isArray(item?.category_id) ? item.category_id : [item?.category_id];

  return refs.some((ref) => {
    const id = resolveCatalogRefId(ref);
    const label = normalizeLookup(resolveCatalogRefLabel(ref) || (typeof ref === 'string' ? ref : ''));
    if (merchantId && id && id === merchantId) return true;
    if (!ignoreGenericLabel && label && label === merchantLabel) return true;
    return false;
  });
};

export const filterSubcategoriesForShop = (
  subcategories: Subcategory[],
  shopDraft: ShopCategoryDraft,
): Subcategory[] => {
  const allowedIds = (shopDraft.subCategoryIds || []).filter(Boolean);
  const allowedNames = (shopDraft.subCategories || [])
    .map(normalizeLookup)
    .filter(Boolean);
  const fallbackName = normalizeLookup(shopDraft.subCategory);

  if (!allowedIds.length && !allowedNames.length && !fallbackName) {
    return subcategories;
  }

  const filtered = subcategories.filter((sub) => {
    const id = sub._id || '';
    const label = normalizeLookup(sub.label || sub.name || sub.value);
    const idAllowed = allowedIds.length ? allowedIds.includes(id) : false;
    const nameAllowed = allowedNames.length ? allowedNames.includes(label) : false;
    const fallbackAllowed = fallbackName ? label === fallbackName : false;
    return idAllowed || nameAllowed || fallbackAllowed;
  });

  return filtered.length ? filtered : subcategories;
};

export const buildCategoryValidationMessage = ({
  name,
  description,
  categoryId,
  subcategoryId,
  itemLabel = 'product',
}: {
  itemLabel?: 'product' | 'service';
  name: string;
  description: string;
  categoryId: string;
  subcategoryId: string;
}) => {
  if (!name.trim() && !description.trim()) {
    return `Please fill ${itemLabel} name and description.`;
  }
  if (!name.trim()) {
    return `Please fill ${itemLabel} name.`;
  }
  if (!description.trim()) {
    return `Please fill ${itemLabel} description.`;
  }
  if (!categoryId) {
    return 'Category could not be resolved from your shop profile. Please update your shop category.';
  }
  if (!subcategoryId) {
    return 'Subcategory could not be resolved from your shop profile. Please update your shop subcategory.';
  }
  return '';
};
