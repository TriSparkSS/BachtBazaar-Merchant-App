import { MerchantOfferType, MerchantSubOfferType } from '../../../../../services/merchantApi';
import { formatRupee } from '../../../../../helpers/currency';
import { MerchantItemMode, toCatalogWording } from './merchantItemMode';

export { formatRupee };

export type RewardCategory =
  | 'percentage'
  | 'flat_discount'
  | 'flat_amount'
  | 'bogo'
  | 'free_item'
  | 'custom'
  | 'combo'
  | 'generic';

export const isComboOfferType = (type: MerchantOfferType | null | undefined): boolean => {
  const value = String(type?.value || '').trim().toLowerCase();
  const label = String(type?.label || '').trim().toLowerCase();
  return value === 'combo_offer' || label === 'combo offer';
};

export const isFirstOfferType = (type: MerchantOfferType | null | undefined): boolean => {
  const value = String(type?.value || '').trim().toLowerCase();
  const label = String(type?.label || '').trim().toLowerCase();
  return value === 'first offer' || label === 'add your first offer';
};

export const getRewardCategory = (type: MerchantOfferType | null | undefined): RewardCategory => {
  const token = `${type?.label || ''} ${type?.value || ''} ${type?.description || ''}`.toLowerCase();
  if (isComboOfferType(type) || token.includes('combo_offer') || token.includes('combo offer')) return 'combo';
  if (token.includes('buy 1') || token.includes('bogo') || token.includes('buy one get')) return 'bogo';
  if (token.includes('free item') || (token.includes('free') && token.includes('item'))) return 'free_item';
  if (
    token.includes('custom reward') ||
    token.includes('cutom reward') ||
    token.includes('cutom_reward') ||
    (token.includes('custom') && token.includes('reward')) ||
    (token.includes('cutom') && token.includes('reward'))
  ) {
    return 'custom';
  }
  if (token.includes('percentage') || token.includes('percent')) return 'percentage';
  if (token.includes('flat amount') || (token.includes('flat') && token.includes('amount'))) return 'flat_amount';
  if (token.includes('flat discount') || token === 'flat' || (token.includes('flat') && !token.includes('amount')))
    return 'flat_discount';
  return 'generic';
};

export const getCategoryTheme = (category: RewardCategory) => {
  switch (category) {
    case 'percentage':
      return { accent: '#7C3AED', soft: '#F5F3FF', border: '#DDD6FE', example: '30% OFF' };
    case 'flat_discount':
      return { accent: '#2563EB', soft: '#EFF6FF', border: '#BFDBFE', example: '₹100 OFF' };
    case 'flat_amount':
      return { accent: '#16A34A', soft: '#F0FDF4', border: '#BBF7D0', example: '₹100 OFF' };
    case 'bogo':
      return { accent: '#2563EB', soft: '#EFF6FF', border: '#BFDBFE', example: 'BUY 1 GET 1' };
    case 'free_item':
      return { accent: '#CA8A04', soft: '#FEFCE8', border: '#FEF08A', example: 'FREE ITEM' };
    case 'custom':
      return { accent: '#DB2777', soft: '#FDF2F8', border: '#FBCFE8', example: 'EXTRA GIFT' };
    case 'combo':
      return { accent: '#EA580C', soft: '#FFF7ED', border: '#FED7AA', example: 'COMBO DEAL' };
    default:
      return { accent: '#64748B', soft: '#F8FAFC', border: '#E2E8F0', example: 'SPECIAL OFFER' };
  }
};

export const subtypeToken = (subtype: MerchantSubOfferType | null | undefined) =>
  `${subtype?.label || ''} ${subtype?.value || ''} ${subtype?.description || ''}`.toLowerCase();

export const isWithPurchaseSubtype = (subtype: MerchantSubOfferType | null | undefined) => {
  const token = subtypeToken(subtype);
  return token.includes('with purchase') || token.includes('with_purchase') || token.includes('minimum purchase');
};

export const isNoMinPurchaseSubtype = (subtype: MerchantSubOfferType | null | undefined) => {
  const token = subtypeToken(subtype);
  return token.includes('no minimum') || token.includes('no_min') || token.includes('without purchase');
};

export const isSameProductSubtype = (subtype: MerchantSubOfferType | null | undefined) => {
  const token = subtypeToken(subtype);
  return token.includes('same product') || token.includes('same_item') || token === 'same';
};

export const isDifferentProductSubtype = (subtype: MerchantSubOfferType | null | undefined) => {
  const token = subtypeToken(subtype);
  return token.includes('different product') || token.includes('different_item') || token === 'different';
};

export const isProductFlatDiscountSubtype = (subtype: MerchantSubOfferType | null | undefined) => {
  const token = subtypeToken(subtype);
  return (
    token.includes('selected product') ||
    token.includes('product discount') ||
    token.includes('specific product') ||
    (token.includes('product') && !token.includes('entire')) ||
    token.includes('category') ||
    token.includes('item discount')
  );
};

export const getFlatDiscountScopeFromSubtype = (
  subtype: MerchantSubOfferType | null | undefined,
): 'cart' | 'product' => (isProductFlatDiscountSubtype(subtype) ? 'product' : 'cart');

export const getSubtypeExpandDetails = (
  subtype: MerchantSubOfferType,
  category: RewardCategory,
): { summary: string; details: string[] } => {
  const description = subtype.description?.trim() || '';
  const label = subtype.label?.trim() || subtype.value || 'Offer option';

  if (category === 'flat_discount') {
    const isProduct = isProductFlatDiscountSubtype(subtype);
    return {
      summary: description || (isProduct ? 'Discount on selected products' : 'Discount on entire bill'),
      details: [
        description || (isProduct
          ? 'Discount will be applied only on selected products or categories.'
          : 'Discount will be applied on the customer’s total bill.'),
        isProduct
          ? 'Customer must include eligible products in the order.'
          : 'Works on cart / order value before other discounts where applicable.',
        isProduct
          ? 'Example: Flat ₹100 OFF on selected product'
          : 'Example: Flat ₹100 OFF on entire bill',
      ],
    };
  }

  return {
    summary: description || 'Select this option',
    details: description ? [description] : [`Use ${label} for this offer setup.`],
  };
};

export const generateAutoOfferTitle = (params: {
  category: RewardCategory;
  discountPercent: string;
  percentageMode: 'flat' | 'upto';
  minimumPurchase?: string;
  flatDiscountScope?: 'cart' | 'product';
  customRewardName?: string;
  selectedSubOfferType?: MerchantSubOfferType | null;
  bogoMode?: 'same' | 'different';
  paidItemName?: string;
  freeItemName?: string;
  freeItemConditionMode?: 'with_purchase' | 'no_min_purchase';
  merchantItemMode?: MerchantItemMode;
}): string => {
  const {
    category,
    discountPercent,
    percentageMode,
    minimumPurchase = '',
    flatDiscountScope = 'cart',
    customRewardName = '',
    selectedSubOfferType,
    bogoMode = 'same',
    paidItemName = '',
    freeItemName = '',
    freeItemConditionMode = 'with_purchase',
    merchantItemMode = 'unknown',
  } = params;

  const minNum = Number(minimumPurchase) || 0;
  const minSuffix = minNum > 0 ? ` on ${formatRupee(minNum)}+` : '';
  const amount = discountPercent.trim();
  const amountValue = Number(amount);
  const amountLabel = amount && Number.isFinite(amountValue) && amountValue > 0 ? formatRupee(amount) : '';
  const itemWord = merchantItemMode === 'service' ? 'Service' : 'Product';
  const subtypeLabel = toCatalogWording(selectedSubOfferType?.label?.trim() || '', merchantItemMode);
  const subtypeTokenValue = subtypeToken(selectedSubOfferType);

  const hideMinPurchaseFreeItem =
    category === 'free_item' &&
    (freeItemConditionMode === 'no_min_purchase' || isNoMinPurchaseSubtype(selectedSubOfferType));

  if (category === 'bogo') {
    const paid = paidItemName.trim();
    const free = freeItemName.trim();
    if (isSameProductSubtype(selectedSubOfferType) || bogoMode === 'same') {
      return paid ? `Buy 1 Get 1 Free on ${paid}` : subtypeLabel || 'Buy 1 Get 1 Free';
    }
    if (isDifferentProductSubtype(selectedSubOfferType) || bogoMode === 'different') {
      return paid && free ? `Buy ${paid} Get ${free} Free` : subtypeLabel || 'Buy One Get One Free';
    }
    return subtypeLabel || 'Buy 1 Get 1 Free';
  }

  if (category === 'free_item') {
    const item = paidItemName.trim() || 'Item';
    if (hideMinPurchaseFreeItem) {
      return subtypeLabel ? `Get ${item} Free · ${subtypeLabel}` : `Get ${item} Free`;
    }
    if (minSuffix) return `Free ${item}${minSuffix}`;
    return subtypeLabel
      ? `Free ${item} · ${subtypeLabel}`
      : `Free ${item} on orders above ${formatRupee(299)}`;
  }

  if (category === 'custom') {
    const name = customRewardName.trim() || subtypeLabel || 'Custom Reward';
    if (hideMinPurchaseFreeItem) return name;
    return minSuffix ? `${name}${minSuffix}` : name;
  }

  if (category === 'percentage') {
    const pct = amount || '0';
    const base = percentageMode === 'upto' ? `Upto ${pct}% OFF` : `${pct}% OFF`;
    if (subtypeLabel && !subtypeTokenValue.includes('percent')) {
      return `${base}${minSuffix} · ${subtypeLabel}`;
    }
    return `${base}${minSuffix}`;
  }

  if (category === 'flat_amount') {
    if (!amountLabel) return subtypeLabel || 'Flat Amount OFF';
    return subtypeLabel ? `${amountLabel} OFF · ${subtypeLabel}` : `${amountLabel} OFF${minSuffix}`;
  }

  if (category === 'flat_discount') {
    const scope =
      flatDiscountScope === 'product' || isProductFlatDiscountSubtype(selectedSubOfferType)
        ? 'product'
        : 'cart';
    if (!amountLabel) {
      if (scope === 'product') return subtypeLabel || `${itemWord} Discount`;
      return subtypeLabel || 'Cart Discount';
    }
    if (scope === 'product') {
      const product = paidItemName.trim();
      if (product) return `${amountLabel} OFF on ${product}`;
      return subtypeLabel ? `${amountLabel} OFF on ${itemWord} · ${subtypeLabel}` : `${amountLabel} OFF on ${itemWord}`;
    }
    if (subtypeTokenValue.includes('entire') || subtypeTokenValue.includes('bill') || subtypeTokenValue.includes('cart')) {
      return subtypeLabel
        ? `${amountLabel} OFF on Entire Bill`
        : `${amountLabel} OFF on Cart`;
    }
    return subtypeLabel
      ? `${amountLabel} OFF on Cart · ${subtypeLabel}`
      : `${amountLabel} OFF on Cart`;
  }

  if (subtypeLabel) return subtypeLabel;
  return amountLabel ? `${amountLabel} OFF` : 'Special Offer';
};

export const isUptoPercentageSubtype = (subtype: MerchantSubOfferType | null | undefined) => {
  const token = subtypeToken(subtype);
  return token.includes('upto') || token.includes('up to') || token.includes('up-to');
};

export const isFlatPercentageSubtype = (subtype: MerchantSubOfferType | null | undefined) => {
  const token = subtypeToken(subtype);
  return token.includes('flat') && (token.includes('percent') || token.includes('%'));
};

export const isUptoPercentageMode = (
  percentageMode: 'flat' | 'upto',
  selectedSubOfferType?: MerchantSubOfferType | null,
) => percentageMode === 'upto' || isUptoPercentageSubtype(selectedSubOfferType);

export const getMinimumUptoDiscountCap = (
  discountPercent: string,
  minimumPurchase: string,
): number | null => {
  const pct = Number(discountPercent);
  const minPurchase = Number(minimumPurchase);
  if (!Number.isFinite(pct) || pct <= 0 || !Number.isFinite(minPurchase) || minPurchase <= 0) {
    return null;
  }
  return (pct / 100) * minPurchase;
};
