import type { MerchantOffer } from '../services/merchantApi';

export const isOfferExpired = (offer: MerchantOffer, now = new Date()) => {
  if (!offer.end_date) return false;
  const end = new Date(offer.end_date);
  return !Number.isNaN(end.getTime()) && end < now;
};

export const resolveOfferProductId = (offer: MerchantOffer & Record<string, unknown>): string => {
  const raw = offer.product_id ?? offer.productId;
  if (typeof raw === 'string') return raw;
  if (raw && typeof raw === 'object' && '_id' in raw) {
    return String((raw as { _id?: string })._id || '');
  }
  return '';
};

export const isActiveMerchantOffer = (offer: MerchantOffer, now = new Date()) =>
  offer.is_deleted !== true &&
  offer.is_active !== false &&
  !offer.is_paused &&
  !isOfferExpired(offer, now);

export const findActiveOffersUsingProduct = (offers: MerchantOffer[], productId: string) =>
  offers.filter(
    (offer) => isActiveMerchantOffer(offer, new Date()) && resolveOfferProductId(offer) === productId,
  );
