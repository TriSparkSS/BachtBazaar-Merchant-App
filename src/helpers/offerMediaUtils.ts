import { buildRasterDisplayUrl } from './resolveDisplayableImageUri';
import { toAbsoluteMediaUrl } from './mediaUrl';

/** Coerce API/draft thumbnail fields into a loadable URI string. */
export const resolveOfferThumbnailRaw = (input: unknown): string => {
  if (!input) return '';
  if (Array.isArray(input)) {
    for (const item of input) {
      const resolved = resolveOfferThumbnailRaw(item);
      if (resolved) return resolved;
    }
    return '';
  }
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

const pushImageUri = (bucket: string[], seen: Set<string>, value: unknown) => {
  const raw = resolveOfferThumbnailRaw(value);
  if (!raw) return;
  const uri = toAbsoluteMediaUrl(raw) || raw;
  if (!uri || seen.has(uri)) return;
  seen.add(uri);
  bucket.push(uri);
};

const productImageFields = [
  'image',
  'imageUrl',
  'image_url',
  'thumbnail',
  'thumbnail_url',
  'thumbnailUrl',
  'photo',
  'product_image',
  'productImage',
  'banner',
  'banner_image',
  'bannerImage',
];

const looksLikeImageValue = (value: string) =>
  /\/uploads\//i.test(value) ||
  /\.(avif|webp|jpe?g|png|gif|heic|heif)(\?|$)/i.test(value) ||
  /^data:image\//i.test(value);

const pushMaybeImage = (bucket: string[], seen: Set<string>, value: unknown) => {
  if (typeof value === 'string' && !looksLikeImageValue(value) && !/^https?:\/\//i.test(value) && !value.startsWith('/')) {
    return;
  }
  pushImageUri(bucket, seen, value);
};

const pushProductImages = (bucket: string[], seen: Set<string>, product: Record<string, any> | null | undefined) => {
  if (!product || typeof product !== 'object') return;
  productImageFields.forEach((field) => pushImageUri(bucket, seen, product[field]));
  if (Array.isArray(product.images)) {
    product.images.forEach((item: unknown) => pushImageUri(bucket, seen, item));
  }
};

const IMAGE_FIELD = /image|thumb|banner|photo|gallery|media|picture|avatar/i;

const pushUnknownImage = (bucket: string[], seen: Set<string>, value: unknown, depth = 0) => {
  if (value == null || depth > 3) return;
  if (typeof value === 'string') {
    pushMaybeImage(bucket, seen, value);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => pushUnknownImage(bucket, seen, item, depth + 1));
    return;
  }
  if (typeof value === 'object') {
    pushImageUri(bucket, seen, value);
    Object.entries(value as Record<string, unknown>).forEach(([key, nested]) => {
      if (depth > 0 && !IMAGE_FIELD.test(key)) return;
      pushUnknownImage(bucket, seen, nested, depth + 1);
    });
  }
};

export const collectOfferImageUris = (offer: Record<string, any> | null | undefined): string[] => {
  if (!offer) return [];
  const uris: string[] = [];
  const seen = new Set<string>();
  pushImageUri(uris, seen, pickOfferThumbnailSource(offer));
  Object.entries(offer).forEach(([key, value]) => {
    if (!IMAGE_FIELD.test(key) && key !== 'products' && key !== 'combo_products') return;
    if (key === 'products' || key === 'combo_products') {
      if (Array.isArray(value)) {
        value.forEach((product) => pushProductImages(uris, seen, product));
      }
      return;
    }
    pushUnknownImage(uris, seen, value);
  });
  return uris;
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
