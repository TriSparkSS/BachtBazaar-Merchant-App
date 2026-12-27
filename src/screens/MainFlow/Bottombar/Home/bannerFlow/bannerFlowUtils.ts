import { toLocalYmd } from '../../../../../helpers/offerCalendarRules';
import { resolveOfferThumbnailRaw } from '../../../../../helpers/offerMediaUtils';
import { buildRasterDisplayUrl } from '../../../../../helpers/resolveDisplayableImageUri';
import { MerchantOffer } from '../../../../../services/merchantApi';
import { API_HOST } from '../../../../../config/env';

export const TITLE_MAX = 50;
export const DESCRIPTION_MAX = 250;
export const TERMS_MAX = 300;
export const MAX_BANNER_DURATION_DAYS = 7;
export const DEFAULT_REDEEM_HOURS = 3;
export const DEFAULT_CLAIM_LIMIT = 24;
export const BANNER_IMAGE_ASPECT_RATIO = 16 / 7;

export const BANNER_POLICY_RULES = [
  {
    icon: 'numeric-1-circle-outline',
    title: 'One live banner at a time',
    description:
      'You can publish only one banner at a time. Create and publish a new banner only after your current banner expires.',
  },
  {
    icon: 'clock-check-outline',
    title: 'Auto draft after expiry',
    description:
      'After publishing, your banner stays live for the selected duration and automatically moves to Draft once it expires.',
  },
] as const;

export const DEFAULT_BANNER_TERMS = [
  'Valid on selected items only',
  'One offer per customer',
  'Cannot be combined with other offers',
  'Till stock lasts',
  'Offer valid within 1 KM radius only',
].join('\n');

export const isBannerDisplayType = (offer: MerchantOffer) =>
  (offer.display_type || '').toLowerCase() === 'banner';

export const isOfferExpired = (offer: MerchantOffer, now = new Date()) => {
  if (!offer.end_date) return false;
  const end = new Date(offer.end_date);
  return !Number.isNaN(end.getTime()) && end < now;
};

export const isOfferPaused = (offer: Pick<MerchantOffer, 'is_paused'>) => Boolean(offer.is_paused);

export const canToggleOfferPause = (offer: MerchantOffer, now = new Date()) =>
  !offer.is_deleted && !isOfferExpired(offer, now);

export const isActiveBannerOffer = (offer: MerchantOffer, now = new Date()) =>
  isBannerDisplayType(offer) &&
  !offer.is_deleted &&
  offer.is_active !== false &&
  !isOfferExpired(offer, now);

export const findActiveMerchantBanner = (offers: MerchantOffer[], now = new Date()) =>
  offers.find((offer) => isActiveBannerOffer(offer, now)) || null;

export const getBannerDurationDays = (start: Date, end: Date) => {
  const from = normalizeDate(start);
  const to = normalizeDate(end);
  return Math.max(1, Math.round((to.getTime() - from.getTime()) / 86400000) + 1);
};

export const formatOfferDateTime = (value?: string) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const resolveBannerMediaUrl = (url?: unknown) => {
  const raw = resolveOfferThumbnailRaw(url);
  return raw ? buildRasterDisplayUrl(raw) : '';
};

export const resolveTemplateUrl = (url?: string) => {
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `${API_HOST}${url.startsWith('/') ? '' : '/'}${url}`;
};

export const formatDateLabel = (date: Date) =>
  date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

export const normalizeDate = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

export const getDefaultBannerEndDate = (start: Date) => {
  const end = normalizeDate(start);
  end.setDate(end.getDate() + MAX_BANNER_DURATION_DAYS);
  return end;
};

export const getMaxBannerEndDate = (start: Date) => getDefaultBannerEndDate(start);

export const toApiDate = (date: Date) => toLocalYmd(normalizeDate(date));

export const formatDateWithHint = (date: Date, today: Date) => {
  const label = formatDateLabel(date);
  const normalized = normalizeDate(date);
  const normalizedToday = normalizeDate(today);
  const diffDays = Math.round((normalized.getTime() - normalizedToday.getTime()) / 86400000);

  if (diffDays === 0) return `${label} (Today)`;
  if (diffDays === MAX_BANNER_DURATION_DAYS) return `${label} (${MAX_BANNER_DURATION_DAYS} Days Later)`;
  if (diffDays > 0) return `${label} (+${diffDays} Days)`;
  return label;
};

export const getMonthGrid = (viewDate: Date) => {
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startWeekday = firstDay.getDay();
  const daysInMonth = lastDay.getDate();
  const cells: Array<Date | null> = [];
  for (let i = 0; i < startWeekday; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
};
