export const MAX_SCRATCH_OFFER_VALIDITY_DAYS = 7;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const normalizeOfferDate = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const addOfferDays = (date: Date, days: number) => {
  const next = normalizeOfferDate(date);
  next.setDate(next.getDate() + days);
  return next;
};

export const getDefaultScratchOfferEndDate = (startDate: Date) =>
  addOfferDays(startDate, MAX_SCRATCH_OFFER_VALIDITY_DAYS);

export const getMaxScratchOfferEndDate = (startDate: Date) =>
  addOfferDays(startDate, MAX_SCRATCH_OFFER_VALIDITY_DAYS);

export const getOfferSpanDays = (startDate: Date, endDate: Date) => {
  const start = normalizeOfferDate(startDate).getTime();
  const end = normalizeOfferDate(endDate).getTime();
  return Math.floor((end - start) / MS_PER_DAY);
};

export const isFutureOfferStart = (startDate: Date, today = normalizeOfferDate(new Date())) =>
  normalizeOfferDate(startDate).getTime() > today.getTime();

export const isWithinScratchOfferValidity = (startDate: Date, endDate: Date) => {
  const span = getOfferSpanDays(startDate, endDate);
  return span >= 0 && span <= MAX_SCRATCH_OFFER_VALIDITY_DAYS;
};

export const clampScratchOfferEndDate = (startDate: Date, endDate: Date) => {
  const start = normalizeOfferDate(startDate);
  const end = normalizeOfferDate(endDate);
  const maxEnd = getMaxScratchOfferEndDate(start);
  if (end < start) return start;
  if (end > maxEnd) return maxEnd;
  return end;
};
