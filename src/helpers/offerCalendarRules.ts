import { OFFER_CALENDAR_DEBUG_CONFIG } from '../config/offerCalendarConfig';
import { MerchantOffer, MerchantSlotStatusResponse } from '../services/merchantApi';

export const toLocalYmd = (date: Date) => {
  const y = date.getFullYear();
  const m = `${date.getMonth() + 1}`.padStart(2, '0');
  const d = `${date.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const parseYmdDate = (ymd: string) => {
  const match = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const date = new Date(y, m, d);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const extractOfferDateKey = (dateValue?: string) => {
  if (!dateValue) return '';
  const isoPrefix = dateValue.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoPrefix) return isoPrefix[1];
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '';
  return toLocalYmd(parsed);
};

export const isCalendarDisplayOffer = (offer: MerchantOffer) =>
  (offer.display_type || '').toLowerCase() === 'calendar' && !offer.is_deleted;

export const isOfferVisibleOnCalendar = (offer: MerchantOffer) =>
  !offer.is_deleted && Boolean(extractOfferDateKey(offer.start_date));

export const getOfferDisplayType = (offer: MerchantOffer) =>
  (offer.display_type || 'offer').toLowerCase();

export const getOfferTypeTheme = (displayType: string) => {
  const themes: Record<string, { color: string; bg: string; label: string; icon: string }> = {
    calendar: { color: '#1D4ED8', bg: '#DBEAFE', label: 'Calendar', icon: 'calendar-check' },
    banner: { color: '#6D28D9', bg: '#EDE9FE', label: 'Banner', icon: 'image-outline' },
    offer: { color: '#047857', bg: '#D1FAE5', label: 'Offer', icon: 'ticket-percent-outline' },
  };
  return themes[displayType] || themes.offer;
};

export const getOfferDateRangeKeys = (offer: MerchantOffer): string[] => {
  const startKey = extractOfferDateKey(offer.start_date);
  if (!startKey) return [];
  const endKey = extractOfferDateKey(offer.end_date) || startKey;
  const startDate = parseYmdDate(startKey);
  const endDate = parseYmdDate(endKey);
  if (!startDate || !endDate) return [startKey];

  const from = startDate.getTime() <= endDate.getTime() ? startDate : endDate;
  const to = startDate.getTime() <= endDate.getTime() ? endDate : startDate;
  const keys: string[] = [];
  const cursor = new Date(from);

  while (cursor.getTime() <= to.getTime()) {
    keys.push(toLocalYmd(cursor));
    cursor.setDate(cursor.getDate() + 1);
    if (keys.length > 400) break;
  }

  return keys;
};

export const formatOfferDateRange = (offer: MerchantOffer) => {
  const start = extractOfferDateKey(offer.start_date);
  const end = extractOfferDateKey(offer.end_date) || start;
  if (!start) return '-';
  if (!end || start === end) {
    return parseYmdDate(start)?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) || start;
  }
  const startLabel = parseYmdDate(start)?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) || start;
  const endLabel = parseYmdDate(end)?.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) || end;
  return `${startLabel} – ${endLabel}`;
};

const appendOfferToDateMap = (map: Map<string, MerchantOffer[]>, dateKey: string, offer: MerchantOffer) => {
  const list = map.get(dateKey) || [];
  if (list.some((item) => item._id === offer._id)) return;
  list.push(offer);
  map.set(dateKey, list);
};

export const groupAllOffersByDate = (offers: MerchantOffer[]) => {
  const map = new Map<string, MerchantOffer[]>();
  offers.filter(isOfferVisibleOnCalendar).forEach((offer) => {
    getOfferDateRangeKeys(offer).forEach((key) => appendOfferToDateMap(map, key, offer));
  });
  return map;
};

export const groupCalendarOffersByDate = (offers: MerchantOffer[]) => {
  const map = new Map<string, MerchantOffer[]>();
  offers.filter(isCalendarDisplayOffer).forEach((offer) => {
    const key = extractOfferDateKey(offer.start_date);
    if (!key) return;
    const list = map.get(key) || [];
    list.push(offer);
    map.set(key, list);
  });
  return map;
};

export const buildCalendarOfferMaps = (offers: MerchantOffer[]) => ({
  allOffersByDate: groupAllOffersByDate(offers),
  calendarOffersByDate: groupCalendarOffersByDate(offers),
  allCalendarOfferDateKeys: getAllCalendarOfferDateKeys(offers),
});

export const getAllCalendarOfferDateKeys = (offers: MerchantOffer[]) =>
  Array.from(groupCalendarOffersByDate(offers).keys());

export const resolveOfferDetailLabel = (offer: MerchantOffer) => {
  const theme = getOfferTypeTheme(getOfferDisplayType(offer));
  const title = offer.title?.trim();
  const range = formatOfferDateRange(offer);
  if (title) return `${title} · ${theme.label} · ${range}`;
  return `${theme.label} · ${range}`;
};

export const daysBetweenYmd = (fromKey: string, toKey: string) => {
  const from = parseYmdDate(fromKey);
  const to = parseYmdDate(toKey);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86400000);
};

export const isGapBlockedForDate = (
  targetKey: string,
  offerDateKeys: string[],
  gapDays = OFFER_CALENDAR_DEBUG_CONFIG.DAYS_GAP_AFTER_OFFER,
) =>
  offerDateKeys.some((offerKey) => {
    const diff = daysBetweenYmd(offerKey, targetKey);
    return diff > 0 && diff <= gapDays;
  });

export type CalendarSlotStatus = {
  bookedCount: number;
  maxAllowed: number;
  isFull: boolean;
  isGapBlocked: boolean;
  hasOffer: boolean;
  hasCalendarOffer: boolean;
  offers: MerchantOffer[];
  canCreate: boolean;
  isLocked: boolean;
  blockReason?: 'past' | 'window' | 'api' | 'full' | 'gap' | 'has_offer';
};

type ResolveSlotParams = {
  dateKey: string;
  allOffersByDate: Map<string, MerchantOffer[]>;
  calendarOffersByDate: Map<string, MerchantOffer[]>;
  allCalendarOfferDateKeys: string[];
  isPast?: boolean;
  isOutsideActiveWindow?: boolean;
  apiLocked?: boolean;
  apiBookedCount?: number;
};

export const resolveCalendarSlotStatus = ({
  dateKey,
  allOffersByDate,
  calendarOffersByDate,
  allCalendarOfferDateKeys,
  isPast = false,
  isOutsideActiveWindow = false,
  apiLocked = false,
  apiBookedCount = 0,
}: ResolveSlotParams): CalendarSlotStatus => {
  const { MAX_OFFERS_PER_DAY, DAYS_GAP_AFTER_OFFER } = OFFER_CALENDAR_DEBUG_CONFIG;
  const offers = allOffersByDate.get(dateKey) || [];
  const calendarOffers = calendarOffersByDate.get(dateKey) || [];
  const calendarBooked = calendarOffers.length;
  const bookedCount = Math.max(calendarBooked, Number(apiBookedCount) || 0);
  const maxAllowed = MAX_OFFERS_PER_DAY;
  const isFull = calendarBooked >= maxAllowed;
  const hasOffer = offers.length > 0;
  const hasCalendarOffer = calendarBooked > 0;
  const isGapBlocked =
    !hasCalendarOffer && isGapBlockedForDate(dateKey, allCalendarOfferDateKeys, DAYS_GAP_AFTER_OFFER);

  let blockReason: CalendarSlotStatus['blockReason'];
  if (hasCalendarOffer) blockReason = 'has_offer';
  else if (isPast) blockReason = 'past';
  else if (isOutsideActiveWindow) blockReason = 'window';
  else if (apiLocked) blockReason = 'api';
  else if (isFull) blockReason = 'full';
  else if (isGapBlocked) blockReason = 'gap';

  const isLocked = Boolean(blockReason && blockReason !== 'has_offer');
  const canCreate =
    !isPast && !isOutsideActiveWindow && !apiLocked && !isFull && !isGapBlocked && !hasCalendarOffer;

  return {
    bookedCount,
    maxAllowed,
    isFull,
    isGapBlocked,
    hasOffer,
    hasCalendarOffer,
    offers,
    canCreate,
    isLocked,
    blockReason,
  };
};

export const isMerchantLocationSlotAvailable = (response?: MerchantSlotStatusResponse | null) => {
  if (!response?.success) return false;
  const remaining = Number(response.data?.slots_remaining ?? 0);
  const isLocked = Boolean(response.meta?.is_locked);
  return remaining > 0 && !isLocked;
};

export const getMerchantLocationSlotMessage = (
  response: MerchantSlotStatusResponse | null | undefined,
  dateKey: string,
) => {
  if (!response) {
    return 'Unable to check slot availability for your location right now.';
  }

  if (isMerchantLocationSlotAvailable(response)) {
    const remaining = Number(response.data?.slots_remaining ?? 0);
    const area = response.meta?.resolved_area?.name?.trim();
    const dateLabel =
      parseYmdDate(dateKey)?.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }) || dateKey;

    if (area) {
      return `${remaining} slot${remaining === 1 ? '' : 's'} available in ${area} on ${dateLabel}.`;
    }

    return `${remaining} slot${remaining === 1 ? '' : 's'} available in your area on ${dateLabel}.`;
  }

  const area = response.meta?.resolved_area?.name?.trim();
  const dateLabel =
    parseYmdDate(dateKey)?.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }) || dateKey;

  if (area) {
    return `No offer slots are available in ${area} on ${dateLabel}. Try another date or move to a supported area.`;
  }

  return 'No offer slots are available in your current location for this date.';
};

export const getCalendarSlotAlertMessage = (status: CalendarSlotStatus, dateKey: string) => {
  const label = parseYmdDate(dateKey)?.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }) || dateKey;

  switch (status.blockReason) {
    case 'gap':
      return `Rest day after your last offer. You can create the next offer after the gap on a later date (not ${label}).`;
    case 'full':
      return `This date already has the maximum ${status.maxAllowed} offer(s). Open the existing offer from the calendar.`;
    case 'window':
      return 'Only today and tomorrow are open for new calendar offers right now.';
    case 'past':
      return 'Past dates cannot be used for new offers.';
    case 'api':
      return 'This calendar slot is locked.';
    default:
      return 'This date is not available for a new offer.';
  }
};

export const validateCalendarOfferDate = (
  dateKey: string,
  offers: MerchantOffer[],
  options?: { isOutsideActiveWindow?: boolean; isPast?: boolean; apiLocked?: boolean },
) => {
  const { allOffersByDate, calendarOffersByDate, allCalendarOfferDateKeys } = buildCalendarOfferMaps(offers);
  const status = resolveCalendarSlotStatus({
    dateKey,
    allOffersByDate,
    calendarOffersByDate,
    allCalendarOfferDateKeys,
    ...options,
  });

  if (status.hasCalendarOffer) {
    return {
      ok: false as const,
      status,
      message: 'A calendar offer already exists for this date. Open it from the calendar.',
    };
  }

  if (!status.canCreate) {
    return {
      ok: false as const,
      status,
      message: getCalendarSlotAlertMessage(status, dateKey),
    };
  }

  return { ok: true as const, status };
};
