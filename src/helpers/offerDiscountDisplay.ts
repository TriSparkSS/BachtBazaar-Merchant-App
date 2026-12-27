import { formatRupee } from './currency';
import { getRewardCategory, RewardCategory } from '../screens/MainFlow/Bottombar/Home/offerFlow/rewardTypeUtils';
import { MerchantOffer } from '../services/merchantApi';

type OfferLike = Pick<
  MerchantOffer,
  'offer_type_id' | 'discount_percentage' | 'discount_value' | 'sub_offer_type_id'
> & {
  sub_offer_type_id?: MerchantOffer['sub_offer_type_id'];
};

const resolveCategory = (offer: OfferLike): RewardCategory => {
  const primary = getRewardCategory(offer.offer_type_id as any);
  if (primary !== 'generic') {
    return primary;
  }
  const sub = offer.sub_offer_type_id;
  if (sub && typeof sub === 'object') {
    return getRewardCategory(sub as any);
  }
  return 'generic';
};

/** Human-readable discount for lists and offer detail (percent vs flat amount vs other). */
export const formatOfferDiscountDisplay = (offer: OfferLike): string => {
  const category = resolveCategory(offer);
  const pct = Number(offer.discount_percentage);
  const flat = Number(offer.discount_value);

  if (category === 'percentage') {
    if (Number.isFinite(pct) && pct > 0) {
      return `${pct}% OFF`;
    }
  }

  if (category === 'flat_discount' || category === 'flat_amount') {
    const amount = Number.isFinite(flat) && flat > 0 ? flat : pct;
    if (Number.isFinite(amount) && amount > 0) {
      return `${formatRupee(amount)} OFF`;
    }
  }

  if (category === 'bogo') {
    return 'Buy 1 Get 1';
  }
  if (category === 'free_item') {
    return 'Free item';
  }
  if (category === 'custom') {
    return 'Custom reward';
  }
  if (category === 'combo') {
    if (Number.isFinite(flat) && flat > 0) {
      return `${formatRupee(flat)} Combo`;
    }
    return 'Combo deal';
  }

  if (Number.isFinite(flat) && flat > 0 && (!Number.isFinite(pct) || pct <= 0)) {
    return `${formatRupee(flat)} OFF`;
  }
  if (Number.isFinite(pct) && pct > 0) {
    return `${pct}% OFF`;
  }

  return 'Special offer';
};

export const formatOfferDiscountShort = (offer: OfferLike): string =>
  formatOfferDiscountDisplay(offer).replace(/\s+OFF$/i, '');
