import { buildRasterDisplayUrl } from './resolveDisplayableImageUri';
import { toAbsoluteMediaUrl } from './mediaUrl';

/** Coerce API/draft thumbnail fields into a loadable URI string. */
export const resolveOfferThumbnailRaw = (input: unknown): string => {
  if (!input) return '';
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return '';
    return trimmed;
  }
  if (typeof input !== 'object' || Array.isArray(input)) return '';

  const record = input as Record<string, any>;
  const direct =
    record.uri ||
    record.url ||
    record.path ||
    record.src ||
    record.location ||
    record.secure_url;
  if (typeof direct === 'string' && direct.trim()) {
    return direct.trim();
  }

  if (typeof record?.img?.data === 'string' && record.img.data.length > 0) {
    const mime = record?.contentType || record?.img?.contentType || 'image/jpeg';
    return `data:${mime};base64,${record.img.data}`;
  }
  if (typeof record?.data === 'string' && record.data.length > 0) {
    const mime = record?.contentType || 'image/jpeg';
    return `data:${mime};base64,${record.data}`;
  }

  return '';
};

export const pickOfferThumbnailSource = (offer: Record<string, any> | null | undefined): string => {
  if (!offer) return '';
  return resolveOfferThumbnailRaw(
    offer.thumbnail ??
      offer.thumbnail_url ??
      offer.thumbnailUrl ??
      offer.banner_image ??
      offer.bannerImage ??
      offer.image ??
      offer.offer_image ??
      offer.offerImage,
  );
};

export const getOfferThumbnailDisplayUri = (offer: Record<string, any> | null | undefined): string => {
  const raw = pickOfferThumbnailSource(offer);
  if (!raw) return '';
  return buildRasterDisplayUrl(raw);
};

export const normalizeMerchantOfferMedia = <T extends Record<string, any>>(offer: T): T => {
  const raw = pickOfferThumbnailSource(offer);
  if (!raw) return offer;
  const absolute = toAbsoluteMediaUrl(raw);
  return absolute ? { ...offer, thumbnail: absolute } : offer;
};

export const formatOfferApprovalStatus = (status?: string) => {
  const raw = String(status || '').trim();
  if (!raw) return '';
  return raw.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
};

export const getOfferApprovalBadgeColors = (status?: string) => {
  const token = String(status || '').trim().toLowerCase();
  if (token === 'approved') {
    return { bg: '#ECFDF5', border: '#A7F3D0', color: '#047857' };
  }
  if (token.includes('reject')) {
    return { bg: '#FEF2F2', border: '#FECACA', color: '#B91C1C' };
  }
  if (token.includes('pending') || token.includes('review')) {
    return { bg: '#FFFBEB', border: '#FDE68A', color: '#B45309' };
  }
  return { bg: '#F1F5F9', border: '#E2E8F0', color: '#475569' };
};
