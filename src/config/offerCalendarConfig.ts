/**
 * Calendar offer limits — change values here only (debug / production).
 *
 * MAX_OFFERS_PER_DAY: how many offers can be created on the same calendar date.
 *   Production: 1 | Debug: try 2, 4, or 5
 *
 * DAYS_GAP_AFTER_OFFER: rest days after an offer play date before the next slot opens.
 *   Example with 1: offer on day 7 → day 8 blocked → day 9 available.
 *   Example with 2: offer on day 7 → days 8–9 blocked → day 10 available.
 */
export const OFFER_CALENDAR_DEBUG_CONFIG = {
  MAX_OFFERS_PER_DAY: 1,
  DAYS_GAP_AFTER_OFFER: 1,
} as const;
