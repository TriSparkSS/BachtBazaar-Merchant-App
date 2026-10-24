import { OFFER_CALENDAR_DEBUG_CONFIG } from '../config/offerCalendarConfig';
import { ExpiredOffer, MerchantOffer } from '../services/merchantApi';
import {
  extractOfferDateKey,
  getOfferDisplayType,
  parseYmdDate,
  toLocalYmd,
  validateCalendarOfferDate,
} from './offerCalendarRules';
const MAX_OFFER_VALIDITY_DAYS = 7;

const normalizeOfferDate = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export type BulkOfferStatus = 'live' | 'upcoming' | 'completed';
export type BulkOfferTypeFilter = 'all' | 'calendar' | 'banner' | 'offer';
export type BulkStatusFilter = 'all' | BulkOfferStatus;

export type BulkOfferReviveDraft = {
  startDate: string;
  endDate: string;
};

export type BulkOfferItem = MerchantOffer & {
  lifecycleStatus: BulkOfferStatus;
  displayTypeKey: 'calendar' | 'banner' | 'offer';
};

const normalizeNow = () => normalizeOfferDate(new Date());

export const resolveBulkOfferDisplayType = (offer: MerchantOffer): 'calendar' | 'banner' | 'offer' => {
  const type = getOfferDisplayType(offer);
  if (type === 'calendar') return 'calendar';
  if (type === 'banner') return 'banner';
  return 'offer';
};

export const resolveBulkOfferLifecycleStatus = (
  offer: MerchantOffer,
  now = normalizeNow(),
): BulkOfferStatus => {
  const end = offer.end_date ? new Date(offer.end_date) : null;
  const start = offer.start_date ? new Date(offer.start_date) : null;

  if (end && !Number.isNaN(end.getTime()) && normalizeOfferDate(end) < now) {
    return 'completed';
  }
  if (start && !Number.isNaN(start.getTime()) && normalizeOfferDate(start) > now) {
    return 'upcoming';
  }
  return 'live';
};

export const mergeBulkOfferLists = (
  liveOffers: MerchantOffer[],
  expiredOffers: ExpiredOffer[],
): BulkOfferItem[] => {
  const map = new Map<string, BulkOfferItem>();

  liveOffers.forEach((offer) => {
    if (!offer?._id || offer.is_deleted) return;
    map.set(offer._id, {
      ...offer,
      lifecycleStatus: resolveBulkOfferLifecycleStatus(offer),
      displayTypeKey: resolveBulkOfferDisplayType(offer),
    });
  });

  expiredOffers.forEach((offer) => {
    if (!offer?._id) return;
    map.set(offer._id, {
      ...offer,
      lifecycleStatus: 'completed',
      displayTypeKey: resolveBulkOfferDisplayType(offer),
    });
  });

  return Array.from(map.values()).sort((a, b) => {
    const aTime = new Date(b.updatedAt || b.end_date || 0).getTime();
    const bTime = new Date(a.updatedAt || a.end_date || 0).getTime();
    return aTime - bTime;
  });
};

export const filterBulkOffers = (
  offers: BulkOfferItem[],
  statusFilter: BulkStatusFilter,
  typeFilter: BulkOfferTypeFilter,
  searchQuery: string,
) => {
  const query = searchQuery.trim().toLowerCase();

  return offers.filter((offer) => {
    if (statusFilter !== 'all' && offer.lifecycleStatus !== statusFilter) return false;
    if (typeFilter !== 'all' && offer.displayTypeKey !== typeFilter) return false;
    if (!query) return true;

    const haystack = [
      offer.title,
      offer.description,
      offer.display_type,
      offer.displayTypeKey,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(query);
  });
};

export const getDefaultReviveDraft = (
  offer: BulkOfferItem,
  liveOffers: MerchantOffer[],
): BulkOfferReviveDraft => {
  const today = normalizeNow();
  const todayKey = toLocalYmd(today);

  if (offer.displayTypeKey === 'calendar') {
    const firstValid = findFirstValidCalendarDate(liveOffers, todayKey, 60);
    const startDate = firstValid || todayKey;
    return { startDate, endDate: getCalendarEndDateForApi(startDate) };
  }

  if (offer.displayTypeKey === 'banner') {
    return { startDate: todayKey, endDate: todayKey };
  }

  const end = new Date(today);
  end.setDate(end.getDate() + MAX_OFFER_VALIDITY_DAYS);
  return {
    startDate: todayKey,
    endDate: toLocalYmd(end),
  };
};

export const getCalendarEndDateForApi = (startKey: string) => {
  const start = parseYmdDate(startKey);
  if (!start) return startKey;
  const end = new Date(start);
  end.setDate(start.getDate() + 1);
  return toLocalYmd(end);
};

export const findFirstValidCalendarDate = (
  liveOffers: MerchantOffer[],
  fromKey: string,
  maxDaysAhead = 45,
) => {
  const from = parseYmdDate(fromKey);
  if (!from) return '';

  for (let offset = 0; offset <= maxDaysAhead; offset += 1) {
    const candidate = new Date(from);
    candidate.setDate(from.getDate() + offset);
    const dateKey = toLocalYmd(candidate);
    const validation = validateCalendarOfferDate(dateKey, liveOffers, { isPast: false });
    if (validation.ok) return dateKey;
  }

  return '';
};

export const validateReviveDraft = (
  offer: BulkOfferItem,
  draft: BulkOfferReviveDraft,
  liveOffers: MerchantOffer[],
): { ok: true } | { ok: false; message: string } => {
  const start = parseYmdDate(draft.startDate);
  const end = parseYmdDate(draft.endDate);
  const today = normalizeNow();

  if (!start || !end) {
    return { ok: false, message: 'Please choose valid dates.' };
  }

  if (normalizeOfferDate(start) < today) {
    return { ok: false, message: 'Start date cannot be in the past.' };
  }

  if (offer.displayTypeKey === 'calendar') {
    const validation = validateCalendarOfferDate(draft.startDate, liveOffers, { isPast: false });
    if (!validation.ok) {
      return { ok: false, message: validation.message };
    }
    return { ok: true };
  }

  if (offer.displayTypeKey === 'banner') {
    if (draft.startDate !== draft.endDate) {
      return { ok: false, message: 'Banner offers use a single-day validity. Pick one date.' };
    }
    return { ok: true };
  }

  if (normalizeOfferDate(end) < normalizeOfferDate(start)) {
    return { ok: false, message: 'End date must be on or after start date.' };
  }

  const spanDays = Math.round((normalizeOfferDate(end).getTime() - normalizeOfferDate(start).getTime()) / 86400000);
  if (spanDays > MAX_OFFER_VALIDITY_DAYS) {
    return {
      ok: false,
      message: `Offer validity cannot exceed ${MAX_OFFER_VALIDITY_DAYS} days.`,
    };
  }

  return { ok: true };
};

export const formatBulkOfferDateLabel = (value?: string) => {
  if (!value) return '-';
  const key = extractOfferDateKey(value);
  const parsed = parseYmdDate(key);
  if (!parsed) return value;
  return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const formatBulkOfferRangeLabel = (start?: string, end?: string) => {
  const startLabel = formatBulkOfferDateLabel(start);
  const endLabel = formatBulkOfferDateLabel(end);
  if (startLabel === endLabel) return startLabel;
  return `${startLabel} – ${endLabel}`;
};

export const getBulkStatusTheme = (status: BulkOfferStatus) => {
  switch (status) {
    case 'live':
      return { label: 'Live', color: '#16A34A', bg: '#ECFDF3', border: '#86EFAC' };
    case 'upcoming':
      return { label: 'Upcoming', color: '#EA580C', bg: '#FFF7ED', border: '#FDBA74' };
    default:
      return { label: 'Completed', color: '#6D28D9', bg: '#F5F3FF', border: '#DDD6FE' };
  }
};

export const getBulkTypeBadge = (type: BulkOfferItem['displayTypeKey']) => {
  switch (type) {
    case 'calendar':
      return { label: 'Calendar Offer', color: '#1D4ED8', bg: '#DBEAFE' };
    case 'banner':
      return { label: 'Banner Offer', color: '#6D28D9', bg: '#EDE9FE' };
    default:
      return { label: 'Offer', color: '#047857', bg: '#D1FAE5' };
  }
};

export const isCalendarDateBlocked = (dateKey: string, liveOffers: MerchantOffer[]) => {
  const validation = validateCalendarOfferDate(dateKey, liveOffers, { isPast: false });
  return !validation.ok;
};

export const getCalendarBlockedHint = (liveOffers: MerchantOffer[]) => {
  const gap = OFFER_CALENDAR_DEBUG_CONFIG.DAYS_GAP_AFTER_OFFER;
  return `Calendar dates with live offers or within ${gap} gap day(s) after them are blocked.`;
};
