import { MerchantOfferType, MerchantSubOfferType } from '../../../../../services/merchantApi';

export type RewardCategory =
  | 'percentage'
  | 'flat_discount'
  | 'flat_amount'
  | 'bogo'
  | 'free_item'
  | 'custom'
  | 'generic';

export const getRewardCategory = (type: MerchantOfferType | null | undefined): RewardCategory => {
  const token = `${type?.label || ''} ${type?.value || ''} ${type?.description || ''}`.toLowerCase();
  if (token.includes('buy 1') || token.includes('bogo') || token.includes('buy one get')) return 'bogo';
  if (token.includes('free item') || (token.includes('free') && token.includes('item'))) return 'free_item';
  if (token.includes('custom reward') || (token.includes('custom') && token.includes('reward'))) return 'custom';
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
      return { accent: '#EA580C', soft: '#FFF7ED', border: '#FED7AA', example: '₹100 OFF' };
    case 'flat_amount':
      return { accent: '#16A34A', soft: '#F0FDF4', border: '#BBF7D0', example: '₹100 OFF' };
    case 'bogo':
      return { accent: '#2563EB', soft: '#EFF6FF', border: '#BFDBFE', example: 'BUY 1 GET 1' };
    case 'free_item':
      return { accent: '#CA8A04', soft: '#FEFCE8', border: '#FEF08A', example: 'FREE ITEM' };
    case 'custom':
      return { accent: '#DB2777', soft: '#FDF2F8', border: '#FBCFE8', example: 'EXTRA GIFT' };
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

export const formatRupee = (value: string | number) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return '₹0';
  return `₹${num.toLocaleString('en-IN')}`;
};
